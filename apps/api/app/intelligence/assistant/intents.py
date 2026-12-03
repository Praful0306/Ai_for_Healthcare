"""Multilingual assistant intent routing, symptom checks, and action confirmation."""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta
from typing import Any, cast
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import (
    Appointment,
    AssistantConfirmResponse,
    AssistantProposedAction,
    AssistantTurnResponse,
    Lang,
    SymptomCode,
    TriageInput,
    TriageResult,
)
from app.core.config import settings
from app.core.errors import NotFound, ProviderUnavailable, RateLimited
from app.core.ids import new_uuid
from app.core.time import IST, to_ist, today_ist, utcnow
from app.db.b_models import AssistantSession, AssistantTurn
from app.intelligence.adapters import gemini as gemini_adapter
from app.intelligence.adapters import sarvam as sarvam_adapter
from app.intelligence.adapters.simulators import ai_sim
from app.intelligence.assistant import guardrails, tts_cache
from app.intelligence.clinical.engine import load_rules
from app.intelligence.clinical.rag import search_guidelines
from app.intelligence.public import evaluate_triage
from app.modules.appointments import service as appointments_service
from app.modules.auth.models import DoctorProfile, UserPreference
from app.modules.consultations.models import Consultation
from app.modules.facilities.models import Facility
from app.modules.notifications import service as notifications_service
from app.modules.patients.models import Patient
from app.modules.tasks.models import Task

logger = logging.getLogger(__name__)

_DAILY_TURN_LIMIT = 30

_INTENT_KEYWORDS: dict[str, tuple[str, ...]] = {
    "cancel_appointment": ("cancel", "ರದ್ದು", "रद्द"),
    "reschedule_appointment": ("reschedule", "postpone", "move appointment", "ಬದಲಾಯಿಸ", "बदल"),
    "book_appointment": ("book", "new appointment", "see a doctor", "ಬುಕ್", "बुक"),
    "next_appointment": (
        "next appointment",
        "when is my appointment",
        "ಅಪಾಯಿಂಟ್ಮೆಂಟ್",
        "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್",
        "अपॉइंटमेंट",
    ),
    "asha_visit": ("asha", "home visit", "ಆಶಾ", "आशा"),
    "doctor_advice": ("doctor say", "doctor advice", "advice", "ವೈದ್ಯರು", "ಸಲಹೆ", "डॉक्टर ने", "सलाह"),
}


def _resolve_language(db: Session, actor: Actor, explicit: Lang | None) -> tuple[Lang, str]:
    gender_pref = "female"
    pref_lang: Lang = "en"
    if actor.user_id is not None:
        pref = db.get(UserPreference, actor.user_id)
        if pref is not None:
            if pref.preferred_language in ("kn", "hi", "en"):
                pref_lang = cast(Lang, pref.preferred_language)
            gender_pref = pref.voice_gender_pref
    lang = explicit if explicit in ("kn", "hi", "en") else pref_lang
    return lang, gender_pref


def _resolve_patient(db: Session, actor: Actor, patient_id: UUID | None) -> Patient | None:
    if patient_id is not None:
        assert_can_read_patient(db, actor, patient_id)
        return db.get(Patient, patient_id)
    if actor.role == "citizen" and actor.user_id is not None:
        return db.scalar(
            select(Patient)
            .where(Patient.owner_user_id == actor.user_id, Patient.deleted_at.is_(None))
            .order_by(Patient.created_at.asc())
        )
    return None


def _extract_symptoms(text: str) -> list[SymptomCode]:
    lowered = text.lower()
    rules = load_rules()
    matched: list[SymptomCode] = []
    for code, meta in rules["symptoms"].items():
        candidates: list[str] = [code.replace("_", " ")]
        candidates.extend(meta["labels"].values())
        for syn_list in meta["synonyms"].values():
            candidates.extend(syn_list)
        if any(cand.lower() in lowered for cand in candidates if len(cand) >= 3):
            matched.append(cast(SymptomCode, code))
    return matched


def _classify_intent(text: str, symptoms: list[SymptomCode]) -> str:
    lowered = text.lower()
    for intent, keywords in _INTENT_KEYWORDS.items():
        if any(kw in lowered for kw in keywords):
            return intent
    if symptoms:
        return "symptom_check"
    return "general_health"


def _fmt_dt(dt: datetime) -> str:
    return to_ist(dt).strftime("%d %b %Y, %I:%M %p")


def _msg_next_appt(lang: Lang, appt: Appointment | None) -> str:
    if appt is None:
        return {
            "en": "You have no upcoming appointments scheduled right now.",
            "kn": "ನಿಮಗೆ ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ಮುಂದಿನ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ನಿಗದಿಯಾಗಿಲ್ಲ.",
            "hi": "अभी आपका कोई आगामी अपॉइंटमेंट निर्धारित नहीं है।",
        }[lang]
    when = _fmt_dt(appt.slot_start)
    return {
        "en": (
            f"Your next appointment is with {appt.doctor_name} "
            f"at {appt.facility_name} on {when}."
        ),
        "kn": (
            f"ನಿಮ್ಮ ಮುಂದಿನ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ {appt.doctor_name} "
            f"({appt.facility_name}) ಅವರೊಂದಿಗೆ {when} ರಂದು ಇದೆ."
        ),
        "hi": (
            f"आपका अगला अपॉइंटमेंट {appt.doctor_name} "
            f"({appt.facility_name}) के साथ {when} को है।"
        ),
    }[lang]


def _msg_asha_visit(lang: Lang, task: Task | None) -> str:
    if task is None:
        return {
            "en": (
                "No upcoming ASHA home visit is currently scheduled. "
                "You can contact your local ASHA anytime."
            ),
            "kn": "ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ಆಶಾ ಮನೆ ಭೇಟಿ ನಿಗದಿಯಾಗಿಲ್ಲ. ಅಗತ್ಯವಿದ್ದರೆ ಆಶಾ ಕಾರ್ಯಕರ್ತೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ.",
            "hi": "अभी कोई आगामी आशा गृह भेंट निर्धारित नहीं है। जरूरत होने पर अपनी आशा दीदी से संपर्क करें।",
        }[lang]
    due = task.due_date.strftime("%d %b %Y")
    return {
        "en": f"Your ASHA task '{task.title}' is scheduled for {due}.",
        "kn": f"ನಿಮ್ಮ ಆಶಾ ಭೇಟಿ ({task.title}) {due} ರಂದು ನಿಗದಿಯಾಗಿದೆ.",
        "hi": f"आपकी आशा भेंट ({task.title}) {due} को निर्धारित है।",
    }[lang]


def _msg_doctor_advice(lang: Lang, consult: Consultation | None) -> str:
    if consult is None:
        return {
            "en": "No signed doctor consultation advice is on record yet.",
            "kn": "ಇನ್ನೂ ಯಾವುದೇ ವೈದ್ಯರ ಸಲಹೆ ದಾಖಲಾಗಿಲ್ಲ.",
            "hi": "अभी तक डॉक्टर की कोई सलाह दर्ज नहीं है।",
        }[lang]
    advice = consult.advice_for_asha or consult.plan
    fu = f" Follow-up on {consult.follow_up_date}." if consult.follow_up_date else ""
    return {
        "en": f"Doctor's advice ({consult.diagnosis_text}): {advice}.{fu}",
        "kn": f"ವೈದ್ಯರ ಸಲಹೆ ({consult.diagnosis_text}): {advice}.{fu}",
        "hi": f"डॉक्टर की सलाह ({consult.diagnosis_text}): {advice}.{fu}",
    }[lang]


def _find_any_available_slot(db: Session) -> tuple[UUID, str, str, datetime] | None:
    doctors = db.execute(
        select(DoctorProfile, Facility)
        .join(Facility, Facility.id == DoctorProfile.facility_id)
        .where(DoctorProfile.verification_status == "APPROVED")
        .order_by(DoctorProfile.user_id.asc())
    ).all()
    for profile, facility in doctors:
        slot = appointments_service.find_earliest_slot(
            db, profile.facility_id, profile.user_id, within_hours=168
        )
        if slot is not None:
            return profile.user_id, facility.name, "Doctor", slot.slot_start
    return None


def _llm_health_answer(query: str, *, lang: Lang, role: str) -> tuple[str, str | None]:
    safe_query = guardrails.strip_pii(query)
    if settings.AI_MODE == "simulate" or (
        not settings.SARVAM_API_KEY and not settings.GEMINI_API_KEY
    ):
        return ai_sim.simulate_llm_reply(safe_query, language=lang), None

    chunks = search_guidelines(safe_query, top_k=2)
    rag_context = "\n\n".join(c.content for c in chunks)
    system_prompt = (
        f"You are Sahayak Sathi, a safe rural health educator. Reply in language '{lang}' "
        "in at most 3 short sentences. Never diagnose, never prescribe medicines, and advise "
        f"consulting an ASHA or PHC doctor.\n\nReference guidelines:\n{rag_context}"
    )
    if settings.SARVAM_API_KEY:
        try:
            raw = sarvam_adapter.generate_chat_reply(
                system_prompt=system_prompt, user_prompt=safe_query
            )
            return guardrails.sanitize_post_llm(raw, role=role), None
        except ProviderUnavailable:
            logger.warning("Sarvam assistant LLM failed; trying Gemini fallback")
    if settings.GEMINI_API_KEY:
        try:
            raw = gemini_adapter.generate_chat_reply(
                system_prompt=system_prompt, user_prompt=safe_query
            )
            return guardrails.sanitize_post_llm(raw, role=role), None
        except ProviderUnavailable:
            logger.warning("Gemini assistant LLM fallback failed")

    return ai_sim.simulate_llm_reply(safe_query, language=lang), "llm_unavailable_fallback"


def handle_turn(
    db: Session,
    actor: Actor,
    *,
    text: str | None = None,
    audio_bytes: bytes | None = None,
    filename: str = "audio.webm",
    patient_id: UUID | None = None,
    language: Lang | None = None,
) -> AssistantTurnResponse:
    """Process one assistant turn (text or audio) with guardrails, intents, and TTS."""
    if actor.user_id is None:
        raise NotFound("User not found.")

    lang, gender_pref = _resolve_language(db, actor, language)

    # Enforce 30 turns/day/user (SPEC §19)
    day_start_utc = datetime.combine(today_ist(), time.min, tzinfo=IST).astimezone(utcnow().tzinfo)
    today_turns = db.scalar(
        select(func.count(AssistantTurn.id)).where(
            AssistantTurn.user_id == actor.user_id,
            AssistantTurn.role == "user",
            AssistantTurn.created_at >= day_start_utc,
        )
    )
    if (today_turns or 0) >= _DAILY_TURN_LIMIT:
        raise RateLimited("Daily assistant turn limit (30/day) reached.")

    patient = _resolve_patient(db, actor, patient_id)
    resolved_patient_id = patient.id if patient is not None else None

    if audio_bytes is not None and not text:
        if settings.AI_MODE == "simulate" or not settings.SARVAM_API_KEY:
            transcript = ai_sim.simulate_stt(audio_bytes, language=lang)
        else:
            transcript = sarvam_adapter.transcribe_audio(
                audio_bytes, language=lang, filename=filename
            )
    else:
        transcript = (text or "").strip()

    if not transcript:
        transcript = "Hello"

    # Session row
    session = db.scalar(
        select(AssistantSession)
        .where(
            AssistantSession.user_id == actor.user_id,
            AssistantSession.patient_id == resolved_patient_id,
        )
        .order_by(AssistantSession.started_at.desc())
    )
    if session is None:
        session = AssistantSession(
            user_id=actor.user_id,
            patient_id=resolved_patient_id,
            language=lang,
        )
        db.add(session)
        db.flush()

    db.add(
        AssistantTurn(
            session_id=session.id,
            user_id=actor.user_id,
            patient_id=resolved_patient_id,
            role="user",
            text=transcript,
        )
    )

    emergency = guardrails.detect_emergency(transcript)
    symptoms = _extract_symptoms(transcript)
    intent = "emergency" if emergency else _classify_intent(transcript, symptoms)

    proposed_action: AssistantProposedAction | None = None
    requires_confirmation = False
    triage_res: TriageResult | None = None
    degraded_reason: str | None = None

    if emergency:
        reply_text = guardrails.emergency_reply(lang)
        if patient is not None and patient.assigned_asha_user_id is not None:
            notifications_service.notify(
                db,
                patient.assigned_asha_user_id,
                f"URGENT assistant alert: {patient.full_name.split()[0]}",
                "Patient reported potential emergency symptoms in Sahayak Sathi.",
                f"/a/patients/{patient.id}",
            )
    elif intent == "next_appointment":
        appts = (
            appointments_service.list_for_patient(
                db, actor, resolved_patient_id, upcoming_only=True
            )
            if resolved_patient_id is not None
            else []
        )
        reply_text = _msg_next_appt(lang, appts[0] if appts else None)
    elif intent == "asha_visit":
        task = (
            db.scalar(
                select(Task)
                .where(Task.patient_id == resolved_patient_id, Task.status == "PENDING")
                .order_by(Task.due_date.asc())
            )
            if resolved_patient_id is not None
            else None
        )
        reply_text = _msg_asha_visit(lang, task)
    elif intent == "doctor_advice":
        consult = (
            db.scalar(
                select(Consultation)
                .where(Consultation.patient_id == resolved_patient_id)
                .order_by(Consultation.signed_at.desc())
            )
            if resolved_patient_id is not None
            else None
        )
        reply_text = _msg_doctor_advice(lang, consult)
    elif intent == "book_appointment" and resolved_patient_id is not None:
        found = _find_any_available_slot(db)
        if found is None:
            reply_text = {
                "en": "No open doctor slots were found in the next 7 days. Please ask your ASHA.",
                "kn": "ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಖಾಲಿ ಸ್ಲಾಟ್ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಆಶಾ ಅವರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
                "hi": "अगले 7 दिनों में कोई खाली स्लॉट उपलब्ध नहीं है। कृपया अपनी आशा से संपर्क करें।",
            }[lang]
        else:
            doc_id, fac_name, _doc_label, slot_start = found
            when = _fmt_dt(slot_start)
            action_id = new_uuid()
            summary = f"Book appointment at {fac_name} on {when}"
            proposed_action = AssistantProposedAction(
                action_id=action_id,
                kind="BOOK_APPOINTMENT",
                summary=summary,
                payload={
                    "patient_id": str(resolved_patient_id),
                    "doctor_user_id": str(doc_id),
                    "slot_start": slot_start.isoformat(),
                },
            )
            requires_confirmation = True
            reply_text = {
                "en": f"I found an open slot at {fac_name} on {when}. Tap Confirm to book it.",
                "kn": f"{fac_name} ನಲ್ಲಿ {when} ರಂದು ಸ್ಲಾಟ್ ಲಭ್ಯವಿದೆ. ಬುಕ್ ಮಾಡಲು ದೃಢೀಕರಿಸಿ.",
                "hi": f"{fac_name} में {when} का स्लॉट उपलब्ध है। बुक करने के लिए कन्फर्म दबाएं।",
            }[lang]
    elif intent == "cancel_appointment" and resolved_patient_id is not None:
        appts = appointments_service.list_for_patient(
            db, actor, resolved_patient_id, upcoming_only=True
        )
        if not appts:
            reply_text = _msg_next_appt(lang, None)
        else:
            appt = appts[0]
            when = _fmt_dt(appt.slot_start)
            action_id = new_uuid()
            proposed_action = AssistantProposedAction(
                action_id=action_id,
                kind="CANCEL_APPOINTMENT",
                summary=f"Cancel appointment with {appt.doctor_name} on {when}",
                payload={"appointment_id": str(appt.id)},
            )
            requires_confirmation = True
            reply_text = {
                "en": f"Do you want to cancel your appointment on {when}? Tap Confirm to proceed.",
                "kn": f"{when} ರಂದು ಇರುವ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ರದ್ದುಗೊಳಿಸಲು ದೃಢೀಕರಿಸಿ.",
                "hi": f"क्या आप {when} का अपॉइंटमेंट रद्द करना चाहते हैं? आगे बढ़ने के लिए कन्फर्म दबाएं।",
            }[lang]
    elif intent == "reschedule_appointment" and resolved_patient_id is not None:
        appts = appointments_service.list_for_patient(
            db, actor, resolved_patient_id, upcoming_only=True
        )
        if not appts:
            reply_text = _msg_next_appt(lang, None)
        else:
            appt = appts[0]
            new_slot_start = appt.slot_start + timedelta(days=1)
            slots = appointments_service.get_doctor_slots(
                db, appt.doctor_user_id, to_ist(new_slot_start).date()
            )
            chosen_start = slots[0].slot_start if slots else new_slot_start
            when = _fmt_dt(chosen_start)
            action_id = new_uuid()
            proposed_action = AssistantProposedAction(
                action_id=action_id,
                kind="RESCHEDULE_APPOINTMENT",
                summary=f"Move appointment to {when}",
                payload={
                    "appointment_id": str(appt.id),
                    "new_slot_start": chosen_start.isoformat(),
                },
            )
            requires_confirmation = True
            reply_text = {
                "en": f"I can move your appointment to {when}. Tap Confirm to reschedule.",
                "kn": f"ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಅನ್ನು {when} ಗೆ ಬದಲಾಯಿಸಬಹುದು. ದೃಢೀಕರಿಸಿ.",
                "hi": f"मैं आपका अपॉइंटमेंट {when} पर बदल सकता हूं। बदलने के लिए कन्फर्म दबाएं।",
            }[lang]
    elif intent == "symptom_check":
        triage_res = evaluate_triage(
            TriageInput(
                patient_id=resolved_patient_id,
                age_years=patient.age_years if patient else None,
                sex=cast(Any, patient.sex) if patient else None,
                is_pregnant=patient.is_pregnant if patient else False,
                gestation_weeks=patient.gestation_weeks if patient else None,
                symptoms=symptoms,
                vitals={},
                language=lang,
            )
        )
        if actor.role == "citizen":
            triage_res = triage_res.model_copy(
                update={"asha_actions": [], "asha_kit_medicines": []}
            )
        if triage_res.risk == "EMERGENCY":
            emergency = True
        reply_text = triage_res.advice_text
    else:
        reply_text, degraded_reason = _llm_health_answer(transcript, lang=lang, role=actor.role)

    audio_file_id = tts_cache.get_or_synthesize_audio(
        db, text=reply_text, language=lang, gender_pref=gender_pref
    )
    reply_audio_url = f"/api/v1/assistant/audio/{audio_file_id}" if audio_file_id else None

    db.add(
        AssistantTurn(
            session_id=session.id,
            user_id=actor.user_id,
            patient_id=resolved_patient_id,
            role="assistant",
            text=reply_text,
            intent=intent,
            tool_used=proposed_action.kind if proposed_action else None,
            audio_file_id=audio_file_id,
            proposed_action=proposed_action.model_dump(mode="json") if proposed_action else None,
            action_confirmed=False if proposed_action else None,
        )
    )
    db.flush()

    return AssistantTurnResponse(
        session_id=session.id,
        transcript=transcript,
        reply_text=reply_text,
        reply_audio_url=reply_audio_url,
        intent=intent,
        emergency=emergency,
        requires_confirmation=requires_confirmation,
        proposed_action=proposed_action,
        triage=triage_res,
        degraded_reason=degraded_reason,
    )


def confirm_action(db: Session, actor: Actor, action_id: UUID) -> AssistantConfirmResponse:
    """Execute a previously proposed write action after explicit user confirmation."""
    if actor.user_id is None:
        raise NotFound("Action not found.")

    turn = db.scalar(
        select(AssistantTurn).where(
            AssistantTurn.user_id == actor.user_id,
            AssistantTurn.proposed_action.is_not(None),
            AssistantTurn.proposed_action["action_id"].astext == str(action_id),
        )
    )
    if turn is None or turn.proposed_action is None:
        raise NotFound("Proposed action not found.")
    if turn.action_confirmed:
        return AssistantConfirmResponse(
            ok=True, message="Action already confirmed.", appointment=None
        )

    kind = str(turn.proposed_action.get("kind"))
    payload: dict[str, Any] = dict(turn.proposed_action.get("payload") or {})

    appt: Appointment | None = None
    msg = "Confirmed."
    if kind == "BOOK_APPOINTMENT":
        appt = appointments_service.book(
            db,
            actor,
            UUID(str(payload["patient_id"])),
            UUID(str(payload["doctor_user_id"])),
            datetime.fromisoformat(str(payload["slot_start"])),
            reason="Booked via Sahayak Sathi assistant",
            booked_by_kind="CITIZEN" if actor.role == "citizen" else "ASHA",
        )
        msg = "Appointment booked successfully."
    elif kind == "CANCEL_APPOINTMENT":
        appt = appointments_service.cancel_appointment(
            db,
            actor,
            UUID(str(payload["appointment_id"])),
            reason="Cancelled via Sahayak Sathi assistant",
        )
        msg = "Appointment cancelled."
    elif kind == "RESCHEDULE_APPOINTMENT":
        appt = appointments_service.reschedule_appointment(
            db,
            actor,
            UUID(str(payload["appointment_id"])),
            datetime.fromisoformat(str(payload["new_slot_start"])),
            reason="Rescheduled via Sahayak Sathi assistant",
        )
        msg = "Appointment rescheduled."

    turn.action_confirmed = True
    db.flush()
    return AssistantConfirmResponse(ok=True, message=msg, appointment=appt)
