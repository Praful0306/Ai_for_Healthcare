"""Pure workflow action planners and transactional outbox event processor."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.core.time import IST, to_ist, today_ist, utcnow
from app.db.b_models import Appointment as AppointmentModel
from app.db.b_models import MessageJob
from app.modules.access.models import AccessGrant
from app.modules.auth.models import DoctorProfile, User
from app.modules.consultations.models import Consultation
from app.modules.events.models import DomainEvent
from app.modules.notifications import service as notifications_service
from app.modules.patients import service as patients_service
from app.modules.referrals import service as referrals_service
from app.modules.referrals.models import Referral
from app.modules.tasks import service as tasks_service

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PlannedJobSpec:
    """Pure specification for a MessageJob to be persisted idempotently."""

    kind: str
    dedupe_key: str
    priority: int
    not_before: datetime
    recipient_user_id: UUID | None = None
    recipient_patient_id: UUID | None = None
    context: dict[str, Any] = field(default_factory=dict)
    expires_at: datetime | None = None


@dataclass(frozen=True)
class NotificationSpec:
    """Pure specification for an immediate in-app notification."""

    user_id: UUID
    title: str
    body: str
    link: str | None = None


@dataclass(frozen=True)
class TaskSpec:
    """Pure specification for an idempotent ASHA task."""

    assignee_user_id: UUID
    patient_id: UUID | None
    type: Literal[
        "ANC_DUE",
        "VACCINE_DUE",
        "FOLLOW_UP",
        "REFERRAL_CHECK",
        "HIGH_RISK_VISIT",
        "REMIND_PATIENT",
        "CUSTOM",
    ]
    title: str
    due_date: date
    priority: int
    source_ref: str


@dataclass(frozen=True)
class WorkflowPlan:
    """Pure output of a workflow planner."""

    jobs: list[PlannedJobSpec] = field(default_factory=list)
    cancel_appointment_id: UUID | None = None
    notifications: list[NotificationSpec] = field(default_factory=list)
    tasks: list[TaskSpec] = field(default_factory=list)


def plan_appointment_jobs(
    *,
    appointment_id: UUID,
    patient_id: UUID,
    owner_user_id: UUID | None,
    slot_start: datetime,
    now: datetime,
    version_tag: str = "v1",
) -> WorkflowPlan:
    """Pure planner creating APPT_CONFIRM, APPT_REMINDER_24H, and APPT_REMINDER_2H specs."""
    ctx = {"appointment_id": str(appointment_id), "slot_start": slot_start.isoformat()}
    jobs = [
        PlannedJobSpec(
            kind="APPT_CONFIRM",
            dedupe_key=f"APPT_CONFIRM:{appointment_id}:{version_tag}",
            priority=2,
            not_before=now,
            recipient_user_id=owner_user_id,
            recipient_patient_id=patient_id,
            context=ctx,
            expires_at=slot_start,
        ),
        PlannedJobSpec(
            kind="APPT_REMINDER_24H",
            dedupe_key=f"APPT_REMINDER_24H:{appointment_id}:{version_tag}",
            priority=2,
            not_before=max(now, slot_start - timedelta(hours=24)),
            recipient_user_id=owner_user_id,
            recipient_patient_id=patient_id,
            context=ctx,
            expires_at=slot_start,
        ),
        PlannedJobSpec(
            kind="APPT_REMINDER_2H",
            dedupe_key=f"APPT_REMINDER_2H:{appointment_id}:{version_tag}",
            priority=3,
            not_before=max(now, slot_start - timedelta(hours=2)),
            recipient_user_id=owner_user_id,
            recipient_patient_id=patient_id,
            context=ctx,
            expires_at=slot_start,
        ),
    ]
    return WorkflowPlan(jobs=jobs)


def plan_appointment_reschedule(
    *,
    appointment_id: UUID,
    patient_id: UUID,
    owner_user_id: UUID | None,
    new_slot_start: datetime,
    now: datetime,
) -> WorkflowPlan:
    """Pure planner cancelling old appointment jobs and planning fresh reminders."""
    tag = f"v{int(now.timestamp())}"
    sub_plan = plan_appointment_jobs(
        appointment_id=appointment_id,
        patient_id=patient_id,
        owner_user_id=owner_user_id,
        slot_start=new_slot_start,
        now=now,
        version_tag=tag,
    )
    return WorkflowPlan(jobs=sub_plan.jobs, cancel_appointment_id=appointment_id)


def plan_appointment_cancel(*, appointment_id: UUID) -> WorkflowPlan:
    """Pure planner cancelling all planned jobs for a cancelled appointment."""
    return WorkflowPlan(cancel_appointment_id=appointment_id)


def plan_consultation_follow_up(
    *,
    consultation_id: UUID,
    patient_id: UUID,
    patient_first_name: str,
    owner_user_id: UUID | None,
    assigned_asha_user_id: UUID | None,
    follow_up_date: date,
    now: datetime,
) -> WorkflowPlan:
    """Pure planner for CONSULTATION_SIGNED with follow_up_date (SPEC §11.3)."""
    reminder_ist = datetime.combine(follow_up_date - timedelta(days=1), time(9, 0), tzinfo=IST)
    jobs = [
        PlannedJobSpec(
            kind="FOLLOW_UP_REMINDER",
            dedupe_key=f"CONSULT_FU:{consultation_id}",
            priority=2,
            not_before=max(now, reminder_ist.astimezone(now.tzinfo or IST)),
            recipient_user_id=owner_user_id,
            recipient_patient_id=patient_id,
            context={
                "consultation_id": str(consultation_id),
                "follow_up_date": str(follow_up_date),
            },
        )
    ]
    tasks: list[TaskSpec] = []
    if assigned_asha_user_id is not None:
        tasks.append(
            TaskSpec(
                assignee_user_id=assigned_asha_user_id,
                patient_id=patient_id,
                type="FOLLOW_UP",
                title=f"{patient_first_name}: Doctor follow-up due",
                due_date=follow_up_date,
                priority=2,
                source_ref=f"CONSULT_FU:{consultation_id}",
            )
        )
    return WorkflowPlan(jobs=jobs, tasks=tasks)


def _upsert_planned_job(db: Session, spec: PlannedJobSpec) -> None:
    existing = db.scalar(select(MessageJob.id).where(MessageJob.dedupe_key == spec.dedupe_key))
    if existing is not None:
        return
    db.add(
        MessageJob(
            kind=spec.kind,
            recipient_user_id=spec.recipient_user_id,
            recipient_patient_id=spec.recipient_patient_id,
            context=spec.context,
            priority=spec.priority,
            not_before=spec.not_before,
            expires_at=spec.expires_at,
            status="PLANNED",
            dedupe_key=spec.dedupe_key,
        )
    )
    db.flush()


def _cancel_jobs_for_appointment(db: Session, appointment_id: UUID) -> None:
    jobs = db.scalars(
        select(MessageJob).where(
            MessageJob.status == "PLANNED",
            MessageJob.context["appointment_id"].astext == str(appointment_id),
        )
    ).all()
    for job in jobs:
        job.status = "CANCELLED"
    db.flush()


def _apply_plan(db: Session, plan: WorkflowPlan) -> None:
    if plan.cancel_appointment_id is not None:
        _cancel_jobs_for_appointment(db, plan.cancel_appointment_id)
    for j in plan.jobs:
        _upsert_planned_job(db, j)
    for n in plan.notifications:
        notifications_service.notify(db, n.user_id, n.title, n.body, n.link)
    for t in plan.tasks:
        tasks_service.create_task(
            db,
            assignee_user_id=t.assignee_user_id,
            patient_id=t.patient_id,
            type=t.type,
            title=t.title,
            due_date=t.due_date,
            priority=t.priority,
            source="AUTOMATION",
            source_ref=t.source_ref,
        )


def _facility_approved_doctors(db: Session, facility_id: UUID) -> list[UUID]:
    return list(
        db.scalars(
            select(DoctorProfile.user_id).where(
                DoctorProfile.facility_id == facility_id,
                DoctorProfile.verification_status == "APPROVED",
            )
        ).all()
    )


def _handle_referral_created(db: Session, payload: dict[str, Any], now: datetime) -> None:
    from app.modules.appointments import service as appointments_service

    referral_id = UUID(str(payload["referral_id"]))
    facility_id, to_doctor_id, urgency, patient_id = referrals_service.get_referral_routing(
        db, referral_id
    )
    contact = patients_service.get_contact(db, patient_id)

    if urgency == "EMERGENCY":
        for doc_id in _facility_approved_doctors(db, facility_id):
            notifications_service.notify(
                db,
                doc_id,
                f"EMERGENCY referral: {contact.first_name}",
                "Immediate emergency referral received. Review referral packet now.",
                f"/d/referrals/{referral_id}",
            )
        return

    within_hours = 24 if urgency == "URGENT" else 168
    slot = appointments_service.find_earliest_slot(db, facility_id, to_doctor_id, within_hours)
    if slot is not None:
        sys_actor = Actor(user_id=None, role="system")
        appt = appointments_service.book(
            db,
            sys_actor,
            patient_id,
            slot.doctor_user_id,
            slot.slot_start,
            f"Auto-booked for {urgency.lower()} referral",
            "AUTOMATION",
            referral_id=referral_id,
        )
        referrals_service.attach_appointment(db, referral_id, appt.id)
        ist_label = to_ist(slot.slot_start).strftime("%d %b %I:%M %p")
        notifications_service.notify(
            db,
            slot.doctor_user_id,
            f"{urgency.title()} referral booked: {contact.first_name}",
            f"Auto-booked slot on {ist_label}. Review referral packet.",
            f"/d/referrals/{referral_id}",
        )
        _upsert_planned_job(
            db,
            PlannedJobSpec(
                kind="REFERRAL_BOOKED",
                dedupe_key=f"REFERRAL_BOOKED:{referral_id}",
                priority=1 if urgency == "URGENT" else 2,
                not_before=now,
                recipient_user_id=contact.owner_user_id,
                recipient_patient_id=patient_id,
                context={"referral_id": str(referral_id), "appointment_id": str(appt.id)},
            ),
        )
        if contact.assigned_asha_user_id is not None:
            tasks_service.create_task(
                db,
                assignee_user_id=contact.assigned_asha_user_id,
                patient_id=patient_id,
                type="REFERRAL_CHECK",
                title=f"{contact.first_name}: Ensure patient reaches facility ({ist_label})",
                due_date=to_ist(slot.slot_start).date(),
                priority=1 if urgency == "URGENT" else 2,
                source="AUTOMATION",
                source_ref=f"REFERRAL_BOOKED:{referral_id}",
            )
        return

    # No slot found: alert facility doctors + admins
    for doc_id in _facility_approved_doctors(db, facility_id):
        notifications_service.notify(
            db,
            doc_id,
            f"Unscheduled {urgency.lower()} referral",
            f"No open slot found within {within_hours}h for {contact.first_name}.",
            f"/d/referrals/{referral_id}",
        )
    for admin_id in db.scalars(
        select(User.id).where(User.role == "admin", User.status == "ACTIVE")
    ).all():
        notifications_service.notify(
            db,
            admin_id,
            f"Unscheduled {urgency.lower()} referral",
            f"No doctor slot available at facility for referral {referral_id}.",
            "/admin/automation",
        )


def _handle_event(db: Session, event: DomainEvent, now: datetime) -> None:
    etype = event.type
    payload = event.payload or {}

    if etype == "REFERRAL_CREATED":
        _handle_referral_created(db, payload, now)
        return

    if etype == "REFERRAL_RESPONDED":
        ref_id = UUID(str(payload["referral_id"]))
        ref = db.get(Referral, ref_id)
        if ref is not None:
            contact = patients_service.get_contact(db, ref.patient_id)
            notifications_service.notify(
                db,
                ref.from_user_id,
                f"Doctor responded for {contact.first_name}",
                ref.advice_for_asha or ref.doctor_response or "Doctor response received.",
                f"/a/referrals/{ref_id}",
            )
        return

    if etype == "CONSULTATION_SIGNED":
        fu_raw = payload.get("follow_up_date")
        if not fu_raw:
            return
        consult_id = UUID(str(payload["consultation_id"]))
        consult = db.get(Consultation, consult_id)
        if consult is not None and consult.follow_up_date is not None:
            contact = patients_service.get_contact(db, consult.patient_id)
            plan = plan_consultation_follow_up(
                consultation_id=consult_id,
                patient_id=consult.patient_id,
                patient_first_name=contact.first_name,
                owner_user_id=contact.owner_user_id,
                assigned_asha_user_id=contact.assigned_asha_user_id,
                follow_up_date=consult.follow_up_date,
                now=now,
            )
            _apply_plan(db, plan)
        return

    if etype == "ACCESS_GRANT_CREATED":
        grant_id = UUID(str(payload["grant_id"]))
        grant = db.get(AccessGrant, grant_id)
        if grant is not None:
            contact = patients_service.get_contact(db, grant.patient_id)
            doc_name = (
                db.scalar(select(User.full_name).where(User.id == grant.doctor_user_id)) or "Doctor"
            )
            exp_ist = to_ist(grant.expires_at).strftime("%d %b %H:%M")
            msg = f"{doc_name} opened records until {exp_ist} IST."
            if contact.owner_user_id is not None:
                notifications_service.notify(
                    db, contact.owner_user_id, "Record access opened", msg, "/c/share"
                )
            if contact.assigned_asha_user_id is not None:
                notifications_service.notify(
                    db,
                    contact.assigned_asha_user_id,
                    f"Record accessed: {contact.first_name}",
                    msg,
                    f"/a/patients/{grant.patient_id}",
                )
        return

    if etype == "APPOINTMENT_BOOKED":
        appt_id = UUID(str(payload["appointment_id"]))
        appt = db.get(AppointmentModel, appt_id)
        if appt is not None:
            contact = patients_service.get_contact(db, appt.patient_id)
            plan = plan_appointment_jobs(
                appointment_id=appt.id,
                patient_id=appt.patient_id,
                owner_user_id=contact.owner_user_id,
                slot_start=appt.slot_start,
                now=now,
            )
            _apply_plan(db, plan)
        return

    if etype == "APPOINTMENT_RESCHEDULED":
        appt_id = UUID(str(payload["appointment_id"]))
        appt = db.get(AppointmentModel, appt_id)
        if appt is not None:
            contact = patients_service.get_contact(db, appt.patient_id)
            plan = plan_appointment_reschedule(
                appointment_id=appt.id,
                patient_id=appt.patient_id,
                owner_user_id=contact.owner_user_id,
                new_slot_start=appt.slot_start,
                now=now,
            )
            _apply_plan(db, plan)
        return

    if etype == "APPOINTMENT_CANCELLED":
        appt_id = UUID(str(payload["appointment_id"]))
        appt = db.get(AppointmentModel, appt_id)
        _apply_plan(db, plan_appointment_cancel(appointment_id=appt_id))
        if appt is not None:
            contact = patients_service.get_contact(db, appt.patient_id)
            notifications_service.notify(
                db,
                appt.doctor_user_id,
                f"Appointment cancelled: {contact.first_name}",
                "An appointment on your schedule was cancelled.",
                "/d/appointments",
            )
            if appt.referral_id is not None and contact.assigned_asha_user_id is not None:
                tasks_service.create_task(
                    db,
                    assignee_user_id=contact.assigned_asha_user_id,
                    patient_id=appt.patient_id,
                    type="REFERRAL_CHECK",
                    title=f"{contact.first_name}: Rebook cancelled referral appointment",
                    due_date=today_ist(),
                    priority=1,
                    source="AUTOMATION",
                    source_ref=f"APPT_CANCEL:{appt.id}",
                )


def process_pending_events(db: Session, *, limit: int = 100) -> int:
    """Consume unprocessed domain_events in order and mark processed_at."""
    now = utcnow()
    events = db.scalars(
        select(DomainEvent)
        .where(DomainEvent.processed_at.is_(None))
        .order_by(DomainEvent.occurred_at.asc())
        .limit(limit)
        .with_for_update(skip_locked=True)
    ).all()

    processed = 0
    for ev in events:
        try:
            with db.begin_nested():
                _handle_event(db, ev, now)
                ev.processed_at = utcnow()
                db.flush()
            processed += 1
        except Exception as exc:
            logger.exception("Failed processing domain event %s (%s): %s", ev.id, ev.type, exc)
    return processed
