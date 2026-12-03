"""Message job dispatcher (SKIP LOCKED + lease) and scheduled maintenance jobs."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import BudgetExhausted, Conflict, Forbidden
from app.core.time import now_ist, to_ist, today_ist, utcnow
from app.db.b_models import (
    Appointment as AppointmentModel,
)
from app.db.b_models import (
    AssistantTurn,
    MessageDelivery,
    MessageJob,
    PushSubscription,
    VoiceWebhookEvent,
)
from app.db.b_models import (
    VoiceCall as VoiceCallModel,
)
from app.intelligence.adapters import webpush as webpush_adapter
from app.intelligence.automation.channel_policy import select_channels
from app.intelligence.voice import budget as voice_budget
from app.intelligence.voice import calls as voice_calls
from app.modules.access.models import AccessCode
from app.modules.auth.models import DoctorProfile, User
from app.modules.consultations.models import Consultation
from app.modules.notifications import service as notifications_service
from app.modules.patients import service as patients_service
from app.modules.referrals.models import Referral
from app.modules.tasks import service as tasks_service

logger = logging.getLogger(__name__)

_JOB_TITLES: dict[str, str] = {
    "APPT_CONFIRM": "Appointment scheduled",
    "APPT_REMINDER_24H": "Appointment reminder (tomorrow)",
    "APPT_REMINDER_2H": "Appointment reminder (in 2 hours)",
    "REFERRAL_BOOKED": "Referral appointment confirmed",
    "FOLLOW_UP_REMINDER": "Doctor follow-up reminder",
    "MISSED_APPT_FOLLOWUP": "Missed appointment follow-up",
    "POST_REFERRAL_CHECK": "Post-referral wellness check",
}


def _deliver_job(db: Session, job: MessageJob) -> None:
    now = utcnow()
    ist_now = now_ist()
    contact = (
        patients_service.get_contact(db, job.recipient_patient_id)
        if job.recipient_patient_id is not None
        else None
    )
    target_user_id = job.recipient_user_id or (contact.owner_user_id if contact else None)

    subs: list[PushSubscription] = []
    if target_user_id is not None:
        subs = list(
            db.scalars(
                select(PushSubscription).where(
                    PushSubscription.user_id == target_user_id,
                    PushSubscription.revoked_at.is_(None),
                )
            ).all()
        )

    active_voice = (
        db.scalar(
            select(VoiceCallModel.id).where(
                VoiceCallModel.status.in_(["DISPATCHED", "IN_PROGRESS"])
            )
        )
        is not None
    )
    budget_ok = voice_budget.can_afford_call(db, priority=job.priority)

    channels = select_channels(
        job_kind=job.kind,
        priority=job.priority,
        allow_ai_calls=contact.preferences.allow_ai_calls if contact else False,
        has_phone=bool(contact and contact.phone),
        has_smartphone=contact.preferences.has_smartphone if contact else True,
        notify_push=contact.preferences.notify_push if contact else True,
        has_push_subscription=bool(subs),
        call_window_start=contact.preferences.call_window_start if contact else "09:00",
        call_window_end=contact.preferences.call_window_end if contact else "19:00",
        now_ist=ist_now,
        quiet_hours_push=settings.QUIET_HOURS_PUSH,
        quiet_hours_voice=settings.QUIET_HOURS_VOICE,
        voice_enabled=settings.VOICE_ENABLED,
        voice_budget_ok=budget_ok,
        voice_active_call=active_voice,
        voice_after_passed=job.attempts > 1,
        asha_after_passed=job.attempts > 1,
        has_assigned_asha=bool(contact and contact.assigned_asha_user_id),
        already_acked=job.status == "ACKED",
    )

    title = _JOB_TITLES.get(job.kind, "Sahayak health update")
    body = f"Update regarding {job.kind.replace('_', ' ').lower()}."

    for ch in channels:
        if ch == "IN_APP":
            if target_user_id is not None:
                nid = notifications_service.notify(
                    db, target_user_id, title, body, "/c/appointments"
                )
                db.add(
                    MessageDelivery(
                        job_id=job.id,
                        channel="IN_APP",
                        status="SENT",
                        provider_ref=str(nid),
                        sent_at=now,
                    )
                )
        elif ch == "PUSH":
            for sub in subs:
                ok, ref = webpush_adapter.send_web_push(
                    endpoint=sub.endpoint,
                    p256dh=sub.p256dh,
                    auth=sub.auth,
                    title=title,
                    body=body,
                    link="/c/appointments",
                )
                db.add(
                    MessageDelivery(
                        job_id=job.id,
                        channel="PUSH",
                        status="SENT" if ok else "FAILED",
                        provider_ref=ref if ok else None,
                        error=None if ok else ref,
                        sent_at=now if ok else None,
                    )
                )
        elif ch == "VOICE" and contact is not None and contact.phone:
            appt_id_raw = (job.context or {}).get("appointment_id")
            appt_id = UUID(str(appt_id_raw)) if appt_id_raw else None
            call_type = "APPT_REMINDER" if "REMINDER" in job.kind else job.kind
            try:
                vc = voice_calls.dispatch_voice_call(
                    db,
                    patient_id=contact.patient_id,
                    call_type=call_type,
                    to_number=contact.phone,
                    language=contact.preferences.preferred_language,
                    patient_first_name=contact.first_name,
                    facility_name=contact.facility_name or "PHC",
                    appointment_id=appt_id,
                    message_job_id=job.id,
                    priority=job.priority,
                    scenario="CONFIRM",
                )
                db.add(
                    MessageDelivery(
                        job_id=job.id,
                        channel="VOICE",
                        status="SENT",
                        provider_ref=str(vc.id),
                        sent_at=now,
                    )
                )
            except (BudgetExhausted, Conflict, Forbidden) as exc:
                db.add(
                    MessageDelivery(
                        job_id=job.id,
                        channel="VOICE",
                        status="SKIPPED",
                        error=str(exc),
                    )
                )
        elif (
            ch == "ASHA_TASK" and contact is not None and contact.assigned_asha_user_id is not None
        ):
            tid = tasks_service.create_task(
                db,
                assignee_user_id=contact.assigned_asha_user_id,
                patient_id=contact.patient_id,
                type="REMIND_PATIENT",
                title=f"Remind {contact.first_name}: {title}",
                due_date=today_ist(),
                priority=job.priority,
                source="AUTOMATION",
                source_ref=f"JOB_FALLBACK:{job.id}",
            )
            db.add(
                MessageDelivery(
                    job_id=job.id,
                    channel="ASHA_TASK",
                    status="SENT",
                    provider_ref=str(tid),
                    sent_at=now,
                )
            )


def dispatch_due_messages(db: Session, *, limit: int = 50) -> int:
    """Claim due PLANNED/expired-lease message_jobs with SKIP LOCKED and deliver them."""
    if not settings.AUTOMATION_ENABLED:
        return 0

    now = utcnow()
    jobs = db.scalars(
        select(MessageJob)
        .where(
            ((MessageJob.status == "PLANNED") & (MessageJob.not_before <= now))
            | ((MessageJob.status == "IN_PROGRESS") & (MessageJob.lease_until < now))
        )
        .order_by(MessageJob.priority.asc(), MessageJob.not_before.asc())
        .limit(limit)
        .with_for_update(skip_locked=True)
    ).all()

    dispatched = 0
    for job in jobs:
        if job.expires_at is not None and job.expires_at <= now:
            job.status = "EXPIRED"
            continue

        job.status = "IN_PROGRESS"
        job.lease_until = now + timedelta(minutes=5)
        job.attempts += 1
        db.flush()

        try:
            _deliver_job(db, job)
            if job.status == "IN_PROGRESS":
                job.status = "DELIVERED"
            job.lease_until = None
            db.flush()
            dispatched += 1
        except Exception as exc:
            logger.exception("Message job %s dispatch failed: %s", job.id, exc)
            job.last_error = str(exc)[:500]
            job.lease_until = None
            job.status = "FAILED" if job.attempts >= 3 else "PLANNED"
            if job.status == "PLANNED":
                job.next_attempt_at = now + timedelta(minutes=15 * job.attempts)
                job.not_before = job.next_attempt_at
            db.flush()
    return dispatched


def run_daily_plan(db: Session) -> int:
    """Auto-mark NO_SHOW appointments >2h past end and sweep stale voice calls."""
    now = utcnow()
    cutoff = now - timedelta(hours=2)
    missed = db.scalars(
        select(AppointmentModel).where(
            AppointmentModel.status.in_(["BOOKED", "CONFIRMED"]),
            AppointmentModel.slot_end < cutoff,
            AppointmentModel.deleted_at.is_(None),
        )
    ).all()
    count = 0
    for appt in missed:
        appt.status = "NO_SHOW"
        contact = patients_service.get_contact(db, appt.patient_id)
        dedupe = f"MISSED_APPT:{appt.id}"
        if db.scalar(select(MessageJob.id).where(MessageJob.dedupe_key == dedupe)) is None:
            db.add(
                MessageJob(
                    kind="MISSED_APPT_FOLLOWUP",
                    recipient_user_id=contact.owner_user_id,
                    recipient_patient_id=appt.patient_id,
                    context={"appointment_id": str(appt.id)},
                    priority=2,
                    not_before=now,
                    status="PLANNED",
                    dedupe_key=dedupe,
                )
            )
        if contact.assigned_asha_user_id is not None:
            tasks_service.create_task(
                db,
                assignee_user_id=contact.assigned_asha_user_id,
                patient_id=appt.patient_id,
                type="FOLLOW_UP",
                title=f"{contact.first_name}: Missed appointment — offer reschedule",
                due_date=today_ist(),
                priority=2,
                source="AUTOMATION",
                source_ref=dedupe,
            )
        count += 1
    count += voice_calls.sweep_stale_voice_calls(db)
    db.flush()
    return count


def run_morning_digest(db: Session) -> int:
    """Send daily 07:00 IST digest notification to active ASHAs and approved doctors."""
    sent = 0
    ashas = db.scalars(select(User.id).where(User.role == "asha", User.status == "ACTIVE")).all()
    for asha_id in ashas:
        notifications_service.notify(
            db,
            asha_id,
            "Today's ASHA plan ready",
            "Open Today view to review scheduled visits, referrals, and follow-up tasks.",
            "/a/today",
        )
        sent += 1

    doctors = db.scalars(
        select(DoctorProfile.user_id).where(DoctorProfile.verification_status == "APPROVED")
    ).all()
    for doc_id in doctors:
        notifications_service.notify(
            db,
            doc_id,
            "Morning clinic digest",
            "Check your dashboard for today's appointments, open referrals, and pending reviews.",
            "/d/dashboard",
        )
        sent += 1
    return sent


def run_escalations(db: Session) -> int:
    """Escalate unacknowledged referrals (URGENT >4h, ROUTINE >48h) and 48h post-referral checks."""
    now = utcnow()
    escalated = 0
    open_refs = db.scalars(
        select(Referral).where(
            Referral.status.in_(["CREATED", "BOOKED"]),
            Referral.acknowledged_at.is_(None),
            Referral.deleted_at.is_(None),
        )
    ).all()
    for ref in open_refs:
        age = now - ref.created_at
        threshold = timedelta(hours=4) if ref.urgency == "URGENT" else timedelta(hours=48)
        if ref.urgency in ("URGENT", "ROUTINE") and age >= threshold:
            dedupe = f"ESC_UNACK:{ref.id}"
            if db.scalar(select(MessageJob.id).where(MessageJob.dedupe_key == dedupe)) is None:
                doc_ids = db.scalars(
                    select(DoctorProfile.user_id).where(
                        DoctorProfile.facility_id == ref.to_facility_id,
                        DoctorProfile.verification_status == "APPROVED",
                    )
                ).all()
                for doc_id in doc_ids:
                    notifications_service.notify(
                        db,
                        doc_id,
                        f"Escalation: Unacknowledged {ref.urgency.lower()} referral",
                        "Referral awaiting doctor acknowledgment.",
                        f"/d/referrals/{ref.id}",
                    )
                db.add(
                    MessageJob(
                        kind="REFERRAL_ESCALATION",
                        recipient_patient_id=ref.patient_id,
                        context={"referral_id": str(ref.id)},
                        priority=1,
                        not_before=now,
                        status="DELIVERED",
                        dedupe_key=dedupe,
                    )
                )
                escalated += 1

        # 48h post-referral check for URGENT/EMERGENCY referrals with no consultation
        if ref.urgency in ("EMERGENCY", "URGENT") and age >= timedelta(hours=48):
            has_consult = (
                db.scalar(
                    select(Consultation.id).where(
                        Consultation.patient_id == ref.patient_id,
                        Consultation.created_at >= ref.created_at,
                    )
                )
                is not None
            )
            if not has_consult:
                pr_dedupe = f"POST_REFERRAL_CHECK:{ref.id}"
                if (
                    db.scalar(select(MessageJob.id).where(MessageJob.dedupe_key == pr_dedupe))
                    is None
                ):
                    contact = patients_service.get_contact(db, ref.patient_id)
                    db.add(
                        MessageJob(
                            kind="POST_REFERRAL_CHECK",
                            recipient_user_id=contact.owner_user_id,
                            recipient_patient_id=ref.patient_id,
                            context={"referral_id": str(ref.id)},
                            priority=1,
                            not_before=now,
                            status="PLANNED",
                            dedupe_key=pr_dedupe,
                        )
                    )
                    escalated += 1

    escalated += voice_calls.sweep_stale_voice_calls(db)
    db.flush()
    return escalated


def run_purge(db: Session) -> int:
    """Purge assistant turns > 30 days, webhook payloads > 30 days, and expired access codes."""
    cutoff = utcnow() - timedelta(days=30)
    purged = 0
    for turn in db.scalars(select(AssistantTurn).where(AssistantTurn.created_at < cutoff)).all():
        db.delete(turn)
        purged += 1
    for evt in db.scalars(
        select(VoiceWebhookEvent).where(VoiceWebhookEvent.received_at < cutoff)
    ).all():
        db.delete(evt)
        purged += 1
    for code in db.scalars(
        select(AccessCode).where(AccessCode.redeem_by < cutoff, AccessCode.redeemed_at.is_(None))
    ).all():
        db.delete(code)
        purged += 1
    db.flush()
    return purged


def job_status_dto(row: MessageJob) -> dict[str, Any]:
    return {
        "id": row.id,
        "kind": row.kind,
        "recipient_user_id": row.recipient_user_id,
        "recipient_patient_id": row.recipient_patient_id,
        "priority": row.priority,
        "status": row.status,
        "attempts": row.attempts,
        "last_error": row.last_error,
        "not_before": to_ist(row.not_before),
        "created_at": to_ist(row.created_at),
    }
