"""Voice call dispatch, secure tool execution, and post-call webhook reconciliation."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import math
import secrets
from datetime import datetime, timedelta
from typing import Any, cast
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import (
    Lang,
    Ok,
    TestCallRequest,
    VoiceCallStatus,
)
from app.contracts.schemas import (
    VoiceCall as VoiceCallSchema,
)
from app.core.config import settings
from app.core.errors import (
    AuthError,
    BudgetExhausted,
    Conflict,
    Forbidden,
    NotFound,
    RateLimited,
    SlotTaken,
    ValidationErr,
)
from app.core.logging import mask_phone, redact_dict
from app.core.security import hash_token, sign_hmac, verify_hmac
from app.core.time import to_ist, today_ist, utcnow
from app.db.b_models import (
    Appointment as AppointmentModel,
)
from app.db.b_models import (
    MessageJob,
    VoiceToolInvocation,
    VoiceWebhookEvent,
)
from app.db.b_models import (
    VoiceCall as VoiceCallModel,
)
from app.db.session import set_rls_vars, system_session, voice_session
from app.intelligence.adapters import omnidim as omnidim_adapter
from app.intelligence.voice import budget as voice_budget
from app.modules.appointments import service as appointments_service
from app.modules.auth.models import DoctorProfile, User
from app.modules.facilities.models import Facility
from app.modules.notifications import service as notifications_service
from app.modules.patients import service as patients_service
from app.modules.tasks import service as tasks_service

logger = logging.getLogger(__name__)

_ALLOWED_TOOLS_MAP: dict[str, list[str]] = {
    "APPT_CONFIRM": [
        "confirm_appointment",
        "reschedule_appointment",
        "cancel_appointment",
        "request_asha_callback",
    ],
    "APPT_REMINDER": [
        "confirm_appointment",
        "reschedule_appointment",
        "cancel_appointment",
        "request_asha_callback",
    ],
    "APPT_BOOKING": ["book_slot", "request_asha_callback"],
    "MISSED_APPT_FOLLOWUP": ["book_slot", "request_asha_callback"],
    "ASHA_VISIT_NOTICE": ["confirm_visit", "request_reschedule_visit", "request_asha_callback"],
    "POST_REFERRAL_CHECK": ["report_reached", "report_danger_sign", "request_asha_callback"],
}

_STATUS_MAP: dict[str, VoiceCallStatus] = {
    "completed": "COMPLETED",
    "no-answer": "NO_ANSWER",
    "no_answer": "NO_ANSWER",
    "busy": "BUSY",
    "failed": "FAILED",
    "voicemail": "VOICEMAIL",
    "voicemail_detected": "VOICEMAIL",
    "canceled": "CANCELED",
    "cancelled": "CANCELED",
    "simulated": "SIMULATED",
}

_OUTCOME_TOOL_REQUIREMENT: dict[str, str] = {
    "CONFIRMED": "confirm_appointment",
    "RESCHEDULED": "reschedule_appointment",
    "CANCELLED": "cancel_appointment",
    "BOOKED": "book_slot",
}

_TOOL_MESSAGES: dict[str, dict[str, str]] = {
    "confirm_appointment": {
        "en": "Thank you, your appointment is confirmed.",
        "kn": "ಧನ್ಯವಾದಗಳು, ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ.",
        "hi": "धन्यवाद, आपका अपॉइंटमेंट कन्फर्म हो गया है।",
    },
    "reschedule_appointment": {
        "en": "Your appointment has been moved to the new time.",
        "kn": "ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಅನ್ನು ಹೊಸ ಸಮಯಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗಿದೆ.",
        "hi": "आपका अपॉइंटमेंट नए समय पर बदल दिया गया है।",
    },
    "cancel_appointment": {
        "en": "Your appointment has been cancelled. Your ASHA will follow up.",
        "kn": "ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಆಶಾ ಕಾರ್ಯಕರ್ತೆ ಸಂಪರ್ಕಿಸುತ್ತಾರೆ.",
        "hi": "आपका अपॉइंटमेंट रद्द कर दिया गया है। आपकी आशा दीदी संपर्क करेंगी।",
    },
    "book_slot": {
        "en": "Your appointment has been booked.",
        "kn": "ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಲಾಗಿದೆ.",
        "hi": "आपका अपॉइंटमेंट बुक हो गया है।",
    },
    "confirm_visit": {
        "en": "Thank you, your ASHA visit is confirmed.",
        "kn": "ಧನ್ಯವಾದಗಳು, ನಿಮ್ಮ ಆಶಾ ಭೇಟಿಯನ್ನು ದೃಢೀಕರಿಸಲಾಗಿದೆ.",
        "hi": "धन्यवाद, आपकी आशा विजिट कन्फर्म हो गई है।",
    },
    "request_reschedule_visit": {
        "en": "Okay, your ASHA will contact you to reschedule the visit.",
        "kn": "ಸರಿ, ಭೇಟಿಯ ಸಮಯ ಬದಲಾಯಿಸಲು ನಿಮ್ಮ ಆಶಾ ಸಂಪರ್ಕಿಸುತ್ತಾರೆ.",
        "hi": "ठीक है, विजिट का समय बदलने के लिए आपकी आशा संपर्क करेंगी।",
    },
    "report_reached": {
        "en": "Thank you for letting us know. Wishing you a speedy recovery.",
        "kn": "ತಿಳಿಸಿದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ಬೇಗ ಗುಣಮುಖರಾಗಿ.",
        "hi": "बताने के लिए धन्यवाद। आपके शीघ्र स्वस्थ होने की कामना है।",
    },
    "report_danger_sign": {
        "en": "Please call 108 now or go to the nearest hospital immediately.",
        "kn": "ದಯವಿಟ್ಟು ತಕ್ಷಣ 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ.",
        "hi": "कृपया अभी 108 पर कॉल करें या तुरंत नजदीकी अस्पताल जाएं।",
    },
    "request_asha_callback": {
        "en": "Your ASHA worker will call you back shortly.",
        "kn": "ನಿಮ್ಮ ಆಶಾ ಕಾರ್ಯಕರ್ತೆ ಶೀಘ್ರದಲ್ಲೇ ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ.",
        "hi": "आपकी आशा दीदी जल्द ही आपको कॉल करेंगी।",
    },
}


def to_voice_call_dto(row: VoiceCallModel) -> VoiceCallSchema:
    """Convert VoiceCall ORM row to API schema."""
    return VoiceCallSchema(
        id=row.id,
        patient_id=row.patient_id,
        call_type=row.call_type,
        to_number_masked=row.to_number_masked,
        language=cast(Lang, row.language),
        status=cast(VoiceCallStatus, row.status),
        duration_sec=row.duration_sec,
        billed_minutes=row.billed_minutes,
        outcome=row.outcome,
        summary=row.summary,
        needs_review=row.needs_review,
        dispatched_at=row.dispatched_at,
        ended_at=row.ended_at,
        created_at=row.created_at,
    )


def _format_slot_label(slot_start: datetime, lang: str) -> str:
    ist_dt = to_ist(slot_start)
    if lang == "kn":
        return ist_dt.strftime("%d %b, %I:%M %p")
    if lang == "hi":
        return ist_dt.strftime("%d %b, %I:%M %p")
    return ist_dt.strftime("%b %d at %I:%M %p")


def _notify_admins_budget_exhausted(db: Session) -> None:
    admin_ids = db.scalars(
        select(User.id).where(User.role == "admin", User.status == "ACTIVE")
    ).all()
    for admin_id in admin_ids:
        notifications_service.notify(
            db,
            admin_id,
            "Voice budget exhausted",
            "Outbound AI voice call skipped: voice budget exhausted or kill switch active.",
            "/admin/voice",
        )


def dispatch_voice_call(
    db: Session,
    *,
    patient_id: UUID | None,
    call_type: str,
    to_number: str,
    language: Lang,
    patient_first_name: str,
    facility_name: str,
    doctor_name: str = "Doctor",
    asha_name: str = "ASHA",
    purpose_text: str = "appointment reminder",
    appointment_id: UUID | None = None,
    message_job_id: UUID | None = None,
    slot_options: list[dict[str, Any]] | None = None,
    priority: int = 2,
    scenario: str = "CONFIRM",
) -> VoiceCallSchema:
    """Validate budget/allowlist/concurrency, persist VoiceCall, and dispatch (simulate/live)."""
    if not settings.VOICE_ENABLED:
        raise BudgetExhausted("Voice calling is disabled.")

    if settings.VOICE_MODE == "live":
        allowed = settings.voice_allowed_numbers_list
        if (not settings.is_prod or allowed) and to_number not in allowed:
            raise Forbidden("Destination number is not in VOICE_ALLOWED_NUMBERS allowlist.")

    active_exists = db.scalar(
        select(VoiceCallModel.id).where(VoiceCallModel.status.in_(["DISPATCHED", "IN_PROGRESS"]))
    )
    if active_exists is not None:
        raise Conflict("Another voice call is currently in progress.")

    reserved = voice_budget.reserve_minutes(
        db, priority=priority, minutes=settings.VOICE_MAX_CALL_MINUTES
    )
    if not reserved:
        _notify_admins_budget_exhausted(db)
        raise BudgetExhausted("Voice budget exhausted or kill switch active.")

    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)
    now = utcnow()
    allowed_tools = _ALLOWED_TOOLS_MAP.get(call_type, ["request_asha_callback"])
    masked = mask_phone(to_number) or "******"

    call = VoiceCallModel(
        message_job_id=message_job_id,
        patient_id=patient_id,
        call_type=call_type,
        to_number_masked=masked,
        to_number_enc=None,
        language=language,
        status="DISPATCHED",
        call_token_hash=token_hash,
        token_expires_at=now + timedelta(minutes=20),
        allowed_tools=allowed_tools,
        slot_options=slot_options or [],
        appointment_id=appointment_id,
        dispatched_at=now,
    )
    db.add(call)
    db.flush()

    metadata = {
        "call_id": str(call.id),
        "sig": sign_hmac(settings.VOICE_META_KEY, str(call.id)),
    }

    appt_ctx: dict[str, str] | None = None
    if appointment_id is not None:
        appt = db.get(AppointmentModel, appointment_id)
        if appt is not None:
            ist_dt = to_ist(appt.slot_start)
            appt_ctx = {
                "date_text": ist_dt.strftime("%Y-%m-%d"),
                "time_text": ist_dt.strftime("%I:%M %p"),
            }

    call_context: dict[str, Any] = {
        "call_type": call_type,
        "call_token": raw_token,
        "language": {"kn": "Kannada", "hi": "Hindi", "en": "English"}.get(language, "English"),
        "patient_first_name": patient_first_name,
        "facility_name": facility_name,
        "doctor_name": doctor_name,
        "asha_name": asha_name,
        "purpose_text": purpose_text,
        "slot_options": [
            {"slot_ref": opt["slot_ref"], "label": opt["label"]} for opt in (slot_options or [])
        ],
    }
    if appt_ctx is not None:
        call_context["appointment"] = appt_ctx

    if settings.VOICE_MODE == "simulate":
        # Commit so voice_session(call.id) in the simulator sees the committed VoiceCall row.
        call_id = call.id
        db.commit()
        from app.intelligence.adapters.simulators.omnidim_sim import run_simulated_call

        run_simulated_call(
            call_id=call_id,
            raw_token=raw_token,
            metadata=metadata,
            scenario=scenario,
        )
        set_rls_vars(db, role="system")
        db.expire_all()
        refreshed = db.get(VoiceCallModel, call_id)
        return to_voice_call_dto(refreshed or call)

    req_id, ext_call_id = omnidim_adapter.dispatch_live_call(
        to_number=to_number,
        language=language,
        call_context=call_context,
        metadata=metadata,
    )
    call.omnidim_request_id = req_id
    call.omnidim_call_id = ext_call_id
    db.flush()
    return to_voice_call_dto(call)


def handle_tool_call(
    *,
    voice_key: str,
    tool: str,
    body: dict[str, Any],
) -> dict[str, Any]:
    """Authenticate, authorize, deduplicate, and execute a voice tool call via voice_session."""
    if not settings.VOICE_TOOL_KEY or not hmac.compare_digest(voice_key, settings.VOICE_TOOL_KEY):
        raise Forbidden("Invalid voice tool key.")

    # Reject forbidden identifier keys (SPEC §12.4: tools never accept patient IDs or phone numbers)
    forbidden_keys = {"patient_id", "phone", "to_number", "health_id", "user_id"}
    if forbidden_keys.intersection(body.keys()):
        raise ValidationErr("Tool payload contains forbidden identifier fields.")

    call_token = str(body.get("call_token") or "")
    if not call_token:
        raise AuthError("Missing call_token.")

    token_digest = hash_token(call_token)
    with system_session() as sdb:
        call = sdb.scalar(
            select(VoiceCallModel).where(VoiceCallModel.call_token_hash == token_digest)
        )
        if call is None:
            raise AuthError("Invalid call token.")
        if call.status not in ("DISPATCHED", "IN_PROGRESS"):
            raise AuthError("Voice call is no longer active.")
        if call.token_expires_at is None or call.token_expires_at <= utcnow():
            raise AuthError("Voice call token has expired.")
        if tool not in call.allowed_tools:
            raise Forbidden(f"Tool '{tool}' is not allowed for this call.")

        invocation_count = sdb.scalar(
            select(func.count(VoiceToolInvocation.id)).where(VoiceToolInvocation.call_id == call.id)
        )
        if (invocation_count or 0) >= 20:
            raise RateLimited("Maximum tool invocations per call exceeded.")

        args_clean = {k: v for k, v in body.items() if k != "call_token"}
        args_hash = hashlib.sha256(
            json.dumps(args_clean, sort_keys=True, default=str).encode("utf-8")
        ).hexdigest()

        existing = sdb.scalar(
            select(VoiceToolInvocation).where(
                VoiceToolInvocation.call_id == call.id,
                VoiceToolInvocation.tool == tool,
                VoiceToolInvocation.args_hash == args_hash,
            )
        )
        if existing is not None:
            return dict(existing.result)

        call_id = call.id
        call_lang = call.language
        patient_id = call.patient_id
        appointment_id = call.appointment_id
        slot_options = list(call.slot_options or [])
        call.status = "IN_PROGRESS"

    result = _execute_voice_tool_in_session(
        call_id=call_id,
        call_lang=call_lang,
        patient_id=patient_id,
        appointment_id=appointment_id,
        slot_options=slot_options,
        tool=tool,
        args=args_clean,
    )

    with system_session() as sdb:
        inv = VoiceToolInvocation(
            call_id=call_id,
            tool=tool,
            args_hash=args_hash,
            request=redact_dict(args_clean),
            result=result,
            status="OK" if result.get("ok") else "ERROR",
        )
        sdb.add(inv)
        sdb.flush()

    return result


def _execute_voice_tool_in_session(
    *,
    call_id: UUID,
    call_lang: str,
    patient_id: UUID | None,
    appointment_id: UUID | None,
    slot_options: list[dict[str, Any]],
    tool: str,
    args: dict[str, Any],
) -> dict[str, Any]:
    lang = call_lang if call_lang in ("en", "kn", "hi") else "en"
    actor = Actor(user_id=None, role="voice", voice_call_id=call_id)

    def _msg(key: str) -> str:
        return _TOOL_MESSAGES.get(key, {}).get(lang, "Done.")

    with voice_session(call_id) as vdb:
        if tool == "confirm_appointment":
            if appointment_id is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Missing appointment")
            appt = vdb.get(AppointmentModel, appointment_id)
            if appt is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Appointment not found")
            appt.confirmation_status = "CONFIRMED_BY_PATIENT"
            if appt.status == "BOOKED":
                appt.status = "CONFIRMED"
            vdb.flush()
            return {"ok": True, "message": _msg("confirm_appointment")}

        if tool == "reschedule_appointment":
            if appointment_id is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Missing appointment")
            slot_ref = str(args.get("slot_ref") or "")
            chosen = next((s for s in slot_options if s.get("slot_ref") == slot_ref), None)
            if chosen is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Unknown slot_ref")
            new_start = datetime.fromisoformat(str(chosen["slot_start"]))
            try:
                appointments_service.reschedule_appointment(
                    vdb, actor, appointment_id, new_start, reason="Rescheduled via voice call"
                )
                return {"ok": True, "message": _msg("reschedule_appointment")}
            except SlotTaken:
                alt = next((s for s in slot_options if s.get("slot_ref") != slot_ref), None)
                if alt is not None:
                    alt_label = alt.get("label")
                    return {
                        "ok": False,
                        "message": f"That slot was just taken. Would {alt_label} work instead?",
                    }
                return _asha_callback_fallback(
                    vdb, patient_id, lang, "Slot race during reschedule"
                )

        if tool == "cancel_appointment":
            if appointment_id is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Missing appointment")
            appointments_service.cancel_appointment(
                vdb, actor, appointment_id, reason="Cancelled via voice call"
            )
            return {"ok": True, "message": _msg("cancel_appointment")}

        if tool == "book_slot":
            if patient_id is None:
                return {"ok": False, "message": _msg("request_asha_callback")}
            slot_ref = str(args.get("slot_ref") or "")
            chosen = next((s for s in slot_options if s.get("slot_ref") == slot_ref), None)
            if chosen is None:
                return _asha_callback_fallback(vdb, patient_id, lang, "Unknown slot_ref")
            doc_id = UUID(str(chosen["doctor_user_id"]))
            slot_start = datetime.fromisoformat(str(chosen["slot_start"]))
            try:
                appointments_service.book(
                    vdb,
                    actor,
                    patient_id,
                    doc_id,
                    slot_start,
                    reason="Booked via voice agent",
                    booked_by_kind="VOICE_AGENT",
                )
                return {"ok": True, "message": _msg("book_slot")}
            except SlotTaken:
                alt = next((s for s in slot_options if s.get("slot_ref") != slot_ref), None)
                if alt is not None:
                    return {
                        "ok": False,
                        "message": f"That slot was just taken. Would {alt.get('label')} work?",
                    }
                return _asha_callback_fallback(vdb, patient_id, lang, "Slot race during booking")

        if tool in ("confirm_visit", "request_reschedule_visit", "report_reached"):
            return {"ok": True, "message": _msg(tool)}

        if tool == "report_danger_sign":
            if patient_id is not None:
                _alert_danger_sign(
                    vdb, patient_id, str(args.get("danger_sign_text") or "Danger sign")
                )
            return {"ok": True, "message": _msg("report_danger_sign")}

        if tool == "request_asha_callback":
            if patient_id is not None:
                _create_asha_callback_task(vdb, patient_id, "Patient requested callback on AI call")
            return {"ok": True, "message": _msg("request_asha_callback")}

        return {"ok": False, "message": _msg("request_asha_callback")}


def _asha_callback_fallback(
    db: Session, patient_id: UUID | None, lang: str, reason: str
) -> dict[str, Any]:
    if patient_id is not None:
        _create_asha_callback_task(db, patient_id, f"Voice tool fallback: {reason}")
    return {
        "ok": False,
        "message": _TOOL_MESSAGES["request_asha_callback"].get(
            lang, "I couldn't do that, your ASHA will call you."
        ),
    }


def _create_asha_callback_task(db: Session, patient_id: UUID, title: str) -> None:
    contact = patients_service.get_contact(db, patient_id)
    if contact.assigned_asha_user_id is None:
        return
    tasks_service.create_task(
        db,
        assignee_user_id=contact.assigned_asha_user_id,
        patient_id=patient_id,
        type="REMIND_PATIENT",
        title=f"{contact.first_name}: {title}",
        due_date=today_ist(),
        priority=1,
        source="AUTOMATION",
    )


def _alert_danger_sign(db: Session, patient_id: UUID, detail: str) -> None:
    contact = patients_service.get_contact(db, patient_id)
    if contact.assigned_asha_user_id is not None:
        notifications_service.notify(
            db,
            contact.assigned_asha_user_id,
            f"URGENT danger sign: {contact.first_name}",
            f"Patient reported danger sign during follow-up call ({detail[:120]}). Advised 108.",
            f"/a/patients/{patient_id}",
        )
        tasks_service.create_task(
            db,
            assignee_user_id=contact.assigned_asha_user_id,
            patient_id=patient_id,
            type="HIGH_RISK_VISIT",
            title=f"URGENT: Check on {contact.first_name} (reported danger sign on call)",
            due_date=today_ist(),
            priority=1,
            source="AUTOMATION",
        )


def handle_webhook(*, path_secret: str, payload: dict[str, Any]) -> Ok:
    """Verify path secret + metadata HMAC, dedupe, redact, charge budget, and reconcile call."""
    if not settings.VOICE_WEBHOOK_PATH_SECRET or not hmac.compare_digest(
        path_secret, settings.VOICE_WEBHOOK_PATH_SECRET
    ):
        raise Forbidden("Invalid webhook path secret.")

    metadata = payload.get("metadata") or {}
    call_id_str = str(metadata.get("call_id") or "")
    sig = str(metadata.get("sig") or "")
    if not call_id_str or not sig or not verify_hmac(settings.VOICE_META_KEY, call_id_str, sig):
        raise Forbidden("Invalid webhook metadata signature.")

    try:
        call_id = UUID(call_id_str)
    except ValueError as exc:
        raise ValidationErr("Invalid metadata.call_id UUID.") from exc

    ext_call_id = str(payload.get("call_id") or payload.get("omnidim_call_id") or call_id_str)

    # Redact payload (drop full transcript unless explicitly enabled)
    redacted_payload = dict(payload)
    if not settings.VOICE_KEEP_TRANSCRIPT:
        redacted_payload.pop("transcript", None)
    redacted_payload = redact_dict(redacted_payload)

    with system_session() as sdb:
        existing_evt = sdb.scalar(
            select(VoiceWebhookEvent.id).where(VoiceWebhookEvent.omnidim_call_id == ext_call_id)
        )
        if existing_evt is not None:
            return Ok(ok=True)

        evt = VoiceWebhookEvent(
            omnidim_call_id=ext_call_id,
            payload_redacted=redacted_payload,
            processed_at=utcnow(),
        )
        try:
            with sdb.begin_nested():
                sdb.add(evt)
                sdb.flush()
        except IntegrityError:
            return Ok(ok=True)

        call = sdb.get(VoiceCallModel, call_id)
        if call is None:
            raise NotFound("Voice call not found.")

        raw_status = str(payload.get("status") or "completed").lower()
        mapped_status = _STATUS_MAP.get(raw_status, "COMPLETED")
        duration_sec = int(payload.get("duration_sec") or payload.get("duration") or 0)
        billed_minutes = float(math.ceil(duration_sec / 60)) if duration_sec > 0 else 0.0

        extracted = dict(payload.get("extracted_variables") or {})
        outcome = str(extracted.get("outcome") or "").upper() or None
        summary = str(payload.get("summary") or "") or None

        # Verify outcome vs tool invocation truth (SPEC §12.5)
        needs_review = False
        if outcome in _OUTCOME_TOOL_REQUIREMENT:
            required_tool = _OUTCOME_TOOL_REQUIREMENT[outcome]
            ok_tool = sdb.scalar(
                select(VoiceToolInvocation.id).where(
                    VoiceToolInvocation.call_id == call.id,
                    VoiceToolInvocation.tool == required_tool,
                    VoiceToolInvocation.status == "OK",
                )
            )
            if ok_tool is None:
                needs_review = True
                if call.patient_id is not None:
                    _create_asha_callback_task(
                        sdb,
                        call.patient_id,
                        f"Verify voice call outcome ({outcome}) — tool call missing",
                    )

        call.status = mapped_status
        call.omnidim_call_id = ext_call_id
        call.ended_at = utcnow()
        call.duration_sec = duration_sec
        call.billed_minutes = billed_minutes
        call.outcome = outcome
        call.summary = summary
        call.extracted = extracted
        call.needs_review = needs_review
        call.call_token_hash = None  # invalidate token on completion

        voice_budget.release_and_charge(
            sdb,
            reserved_minutes=settings.VOICE_MAX_CALL_MINUTES,
            billed_minutes=billed_minutes,
        )

        # Reconcile linked message_job if present
        if call.message_job_id is not None:
            job = sdb.get(MessageJob, call.message_job_id)
            if job is not None:
                if outcome in {
                    "CONFIRMED",
                    "RESCHEDULED",
                    "CANCELLED",
                    "BOOKED",
                    "VISIT_CONFIRMED",
                    "REACHED_HOSPITAL",
                }:
                    job.status = "ACKED"
                elif mapped_status in {"NO_ANSWER", "BUSY", "FAILED", "VOICEMAIL"}:
                    job.status = "FAILED"
                    job.last_error = f"Voice outcome: {mapped_status}"
                    if call.patient_id is not None:
                        _create_asha_callback_task(
                            sdb, call.patient_id, f"Follow up: AI call {mapped_status.lower()}"
                        )

        sdb.flush()
    return Ok(ok=True)


def sweep_stale_voice_calls(db: Session) -> int:
    """Mark calls stuck > 30 min as FAILED_NO_WEBHOOK and release budget."""
    cutoff = utcnow() - timedelta(minutes=30)
    stale_calls = db.scalars(
        select(VoiceCallModel).where(
            VoiceCallModel.status.in_(["DISPATCHED", "IN_PROGRESS"]),
            VoiceCallModel.dispatched_at < cutoff,
        )
    ).all()
    count = 0
    for call in stale_calls:
        call.status = "FAILED_NO_WEBHOOK"
        call.needs_review = True
        call.ended_at = utcnow()
        call.call_token_hash = None
        voice_budget.release_and_charge(
            db, reserved_minutes=settings.VOICE_MAX_CALL_MINUTES, billed_minutes=0.0
        )
        if call.patient_id is not None:
            _create_asha_callback_task(
                db, call.patient_id, "Follow up: AI call webhook missing after 30m"
            )
        count += 1
    db.flush()
    return count


def run_admin_test_call(db: Session, body: TestCallRequest) -> VoiceCallSchema:
    """Admin test call endpoint (B17): exercises allowlist + simulator/live dispatch."""
    return dispatch_voice_call(
        db,
        patient_id=None,
        call_type=body.call_type,
        to_number=body.to_number,
        language=body.language,
        patient_first_name="Test Patient",
        facility_name="PHC Garag",
        doctor_name="Dr. Sahayak",
        asha_name="Sunita",
        purpose_text="test appointment check",
        priority=1,
        scenario=body.scenario,
    )


def request_booking_call(
    db: Session, actor: Actor, *, patient_id: UUID, purpose: str | None = None
) -> VoiceCallSchema:
    """Citizen 'Book by phone call' (B12): finds up to 3 open slots and dispatches APPT_BOOKING."""
    assert_can_read_patient(db, actor, patient_id)
    contact = patients_service.get_contact(db, patient_id)
    if not contact.phone:
        raise ValidationErr("Patient phone number is required to place a booking call.")

    doctors = db.execute(
        select(DoctorProfile, Facility)
        .join(Facility, Facility.id == DoctorProfile.facility_id)
        .where(DoctorProfile.verification_status == "APPROVED")
        .limit(3)
    ).all()

    slot_options: list[dict[str, Any]] = []
    idx = 1
    for profile, _facility in doctors:
        earliest = appointments_service.find_earliest_slot(
            db, profile.facility_id, profile.user_id, within_hours=72
        )
        if earliest is not None:
            slot_options.append(
                {
                    "slot_ref": f"s{idx}",
                    "label": _format_slot_label(
                        earliest.slot_start, contact.preferences.preferred_language
                    ),
                    "doctor_user_id": str(earliest.doctor_user_id),
                    "slot_start": earliest.slot_start.isoformat(),
                }
            )
            idx += 1

    return dispatch_voice_call(
        db,
        patient_id=patient_id,
        call_type="APPT_BOOKING",
        to_number=contact.phone,
        language=contact.preferences.preferred_language,
        patient_first_name=contact.first_name,
        facility_name=contact.facility_name or "PHC",
        purpose_text=purpose or "doctor appointment booking",
        slot_options=slot_options,
        priority=2,
        scenario="CONFIRM",
    )
