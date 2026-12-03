"""Appointments, doctor availability, slot generation, and booking service."""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from typing import Literal, cast
from uuid import UUID

from sqlalchemy import and_, delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient, can_read_patient
from app.contracts.schemas import (
    Appointment as AppointmentSchema,
)
from app.contracts.schemas import (
    AppointmentMode,
    AppointmentStatus,
    AvailabilityRule,
    BookedByKind,
    ConfirmationStatus,
    DoctorPublic,
    Lang,
    PracticeType,
    Slot,
)
from app.core.errors import Conflict, DoctorNotVerified, Forbidden, NotFound, SlotTaken
from app.core.time import IST, to_ist, today_ist, utcnow
from app.db.b_models import Appointment as AppointmentModel
from app.db.b_models import AvailabilityException, DoctorAvailability
from app.modules.auth.models import DoctorProfile, User
from app.modules.events import service as events_service
from app.modules.facilities.models import Facility
from app.modules.patients.models import Patient


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _parse_hhmm(value: str) -> time:
    parts = value.strip().split(":")
    if len(parts) != 2:
        raise ValueError(f"Invalid HH:MM time: {value}")
    return time(hour=int(parts[0]), minute=int(parts[1]))


def _to_appointment_dto(db: Session, row: AppointmentModel) -> AppointmentSchema:
    patient_name = (
        db.scalar(select(Patient.full_name).where(Patient.id == row.patient_id)) or "Patient"
    )
    doctor_name = db.scalar(select(User.full_name).where(User.id == row.doctor_user_id)) or "Doctor"
    facility_name = (
        db.scalar(select(Facility.name).where(Facility.id == row.facility_id)) or "Facility"
    )
    return AppointmentSchema(
        id=row.id,
        patient_id=row.patient_id,
        patient_name=patient_name,
        doctor_user_id=row.doctor_user_id,
        doctor_name=doctor_name,
        facility_id=row.facility_id,
        facility_name=facility_name,
        slot_start=_ensure_utc(row.slot_start),
        slot_end=_ensure_utc(row.slot_end),
        mode=cast(AppointmentMode, row.mode),
        status=cast(AppointmentStatus, row.status),
        reason=row.reason,
        booked_by_kind=cast(BookedByKind, row.booked_by_kind),
        referral_id=row.referral_id,
        confirmation_status=cast(ConfirmationStatus, row.confirmation_status),
        created_at=_ensure_utc(row.created_at),
    )


def list_public_doctors(
    db: Session,
    *,
    specialization: str | None = None,
    practice_type: str | None = None,
    language: str | None = None,
    district: str | None = None,
) -> list[DoctorPublic]:
    """List verified (APPROVED) doctors with optional filters."""
    stmt = (
        select(DoctorProfile, User, Facility)
        .join(User, User.id == DoctorProfile.user_id)
        .join(Facility, Facility.id == DoctorProfile.facility_id)
        .where(
            DoctorProfile.verification_status == "APPROVED",
            User.status == "ACTIVE",
        )
        .order_by(User.full_name.asc())
    )
    if specialization:
        stmt = stmt.where(DoctorProfile.specialization.ilike(f"%{specialization.strip()}%"))
    if practice_type:
        stmt = stmt.where(DoctorProfile.practice_type == practice_type.strip().upper())
    if district:
        stmt = stmt.where(Facility.district.ilike(f"%{district.strip()}%"))
    if language:
        lang = language.strip().lower()
        stmt = stmt.where(DoctorProfile.languages.contains([lang]))

    rows = db.execute(stmt).all()
    return [
        DoctorPublic(
            user_id=profile.user_id,
            public_code=user.public_code or "",
            full_name=user.full_name,
            qualification=profile.qualification,
            specialization=profile.specialization,
            years_experience=profile.years_experience,
            languages=[cast(Lang, lng) for lng in profile.languages if lng in ("kn", "hi", "en")],
            practice_type=cast(PracticeType, profile.practice_type),
            facility_id=profile.facility_id,
            facility_name=facility.name,
            district=facility.district,
            verified=True,
        )
        for profile, user, facility in rows
    ]


def get_availability(db: Session, doctor_user_id: UUID) -> list[AvailabilityRule]:
    """Return weekly availability template rules for a doctor."""
    rows = db.scalars(
        select(DoctorAvailability)
        .where(DoctorAvailability.doctor_user_id == doctor_user_id)
        .order_by(DoctorAvailability.day_of_week.asc(), DoctorAvailability.start_time.asc())
    ).all()
    return [
        AvailabilityRule(
            day_of_week=r.day_of_week,
            start_time=r.start_time,
            end_time=r.end_time,
            slot_minutes=r.slot_minutes,
            mode=cast(AppointmentMode, r.mode),
            active=r.active,
        )
        for r in rows
    ]


def put_availability(
    db: Session, actor: Actor, rules: list[AvailabilityRule]
) -> list[AvailabilityRule]:
    """Replace a verified doctor's weekly availability template rules."""
    if actor.user_id is None or actor.role != "doctor":
        raise Forbidden("Only approved doctors can update availability.")

    db.execute(delete(DoctorAvailability).where(DoctorAvailability.doctor_user_id == actor.user_id))
    for rule in rules:
        start_t = _parse_hhmm(rule.start_time)
        end_t = _parse_hhmm(rule.end_time)
        if end_t <= start_t:
            raise Conflict("Availability end_time must be after start_time.")
        db.add(
            DoctorAvailability(
                doctor_user_id=actor.user_id,
                day_of_week=rule.day_of_week,
                start_time=rule.start_time,
                end_time=rule.end_time,
                slot_minutes=rule.slot_minutes,
                mode=rule.mode,
                active=rule.active,
            )
        )
    db.flush()
    return get_availability(db, actor.user_id)


def get_doctor_slots(
    db: Session,
    doctor_user_id: UUID,
    target_date: date,
    *,
    now_utc: datetime | None = None,
) -> list[Slot]:
    """Generate future available IST slots for an approved doctor on a given calendar date."""
    profile = db.scalar(
        select(DoctorProfile).where(
            DoctorProfile.user_id == doctor_user_id,
            DoctorProfile.verification_status == "APPROVED",
        )
    )
    if profile is None:
        raise NotFound("Doctor not found.")

    current_utc = _ensure_utc(now_utc or utcnow())

    exc = db.scalar(
        select(AvailabilityException).where(
            AvailabilityException.doctor_user_id == doctor_user_id,
            AvailabilityException.exception_date == target_date,
        )
    )
    windows: list[tuple[str, str, int]] = []
    if exc is not None:
        if not exc.is_available:
            return []
        if exc.start_time and exc.end_time:
            windows.append((exc.start_time, exc.end_time, 15))
    else:
        rules = db.scalars(
            select(DoctorAvailability)
            .where(
                DoctorAvailability.doctor_user_id == doctor_user_id,
                DoctorAvailability.day_of_week == target_date.weekday(),
                DoctorAvailability.active.is_(True),
            )
            .order_by(DoctorAvailability.start_time.asc())
        ).all()
        windows = [(r.start_time, r.end_time, r.slot_minutes) for r in rules]

    if not windows:
        return []

    day_start_utc = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(UTC)
    day_end_utc = datetime.combine(target_date, time.max, tzinfo=IST).astimezone(UTC)

    booked_starts = {
        _ensure_utc(dt)
        for dt in db.scalars(
            select(AppointmentModel.slot_start).where(
                AppointmentModel.doctor_user_id == doctor_user_id,
                AppointmentModel.status != "CANCELLED",
                AppointmentModel.slot_start >= day_start_utc,
                AppointmentModel.slot_start <= day_end_utc,
            )
        ).all()
    }

    slots_by_start: dict[datetime, Slot] = {}
    for start_str, end_str, slot_minutes in windows:
        start_t = _parse_hhmm(start_str)
        end_t = _parse_hhmm(end_str)
        cursor_ist = datetime.combine(target_date, start_t, tzinfo=IST)
        window_end_ist = datetime.combine(target_date, end_t, tzinfo=IST)
        delta = timedelta(minutes=slot_minutes)

        while cursor_ist + delta <= window_end_ist:
            slot_start_utc = cursor_ist.astimezone(UTC)
            slot_end_utc = (cursor_ist + delta).astimezone(UTC)
            if slot_start_utc > current_utc and slot_start_utc not in booked_starts:
                slots_by_start[slot_start_utc] = Slot(
                    doctor_user_id=doctor_user_id,
                    facility_id=profile.facility_id,
                    slot_start=slot_start_utc,
                    slot_end=slot_end_utc,
                    available=True,
                )
            cursor_ist += delta

    return [slots_by_start[k] for k in sorted(slots_by_start)]


def find_earliest_slot(
    db: Session, facility_id: UUID, doctor_user_id: UUID | None, within_hours: int
) -> Slot | None:
    """Find the earliest available future slot within `within_hours` at a facility."""
    now_utc = utcnow()
    cutoff_utc = now_utc + timedelta(hours=within_hours)
    start_ist_date = to_ist(now_utc).date()
    end_ist_date = to_ist(cutoff_utc).date()

    candidate_doctors: list[UUID] = []
    if doctor_user_id is not None:
        approved = db.scalar(
            select(DoctorProfile.user_id).where(
                DoctorProfile.user_id == doctor_user_id,
                DoctorProfile.verification_status == "APPROVED",
            )
        )
        if approved is not None:
            candidate_doctors.append(approved)

    other_doctors = db.scalars(
        select(DoctorProfile.user_id)
        .where(
            DoctorProfile.facility_id == facility_id,
            DoctorProfile.verification_status == "APPROVED",
        )
        .order_by(DoctorProfile.user_id.asc())
    ).all()
    for doc_id in other_doctors:
        if doc_id not in candidate_doctors:
            candidate_doctors.append(doc_id)

    if not candidate_doctors:
        return None

    # Check named doctor first across the window, then any approved facility doctor
    if doctor_user_id is not None and candidate_doctors[0] == doctor_user_id:
        named_slot = _earliest_for_doctors(
            db, [doctor_user_id], start_ist_date, end_ist_date, now_utc, cutoff_utc
        )
        if named_slot is not None:
            return named_slot
        rest = candidate_doctors[1:]
        if not rest:
            return None
        return _earliest_for_doctors(db, rest, start_ist_date, end_ist_date, now_utc, cutoff_utc)

    return _earliest_for_doctors(
        db, candidate_doctors, start_ist_date, end_ist_date, now_utc, cutoff_utc
    )


def _earliest_for_doctors(
    db: Session,
    doctor_ids: list[UUID],
    start_date: date,
    end_date: date,
    now_utc: datetime,
    cutoff_utc: datetime,
) -> Slot | None:
    best: Slot | None = None
    day = start_date
    while day <= end_date:
        for doc_id in doctor_ids:
            try:
                slots = get_doctor_slots(db, doc_id, day, now_utc=now_utc)
            except NotFound:
                continue
            for slot in slots:
                if now_utc < slot.slot_start <= cutoff_utc and (
                    best is None or slot.slot_start < best.slot_start
                ):
                    best = slot
        day += timedelta(days=1)
    return best


def _slot_duration_minutes(db: Session, doctor_user_id: UUID, slot_start_utc: datetime) -> int:
    ist_dt = to_ist(slot_start_utc)
    rules = db.scalars(
        select(DoctorAvailability).where(
            DoctorAvailability.doctor_user_id == doctor_user_id,
            DoctorAvailability.day_of_week == ist_dt.weekday(),
            DoctorAvailability.active.is_(True),
        )
    ).all()
    t_str = ist_dt.strftime("%H:%M")
    for rule in rules:
        if rule.start_time <= t_str < rule.end_time:
            return rule.slot_minutes
    return 15


def book(
    db: Session,
    actor: Actor,
    patient_id: UUID,
    doctor_user_id: UUID,
    slot_start: datetime,
    reason: str | None,
    booked_by_kind: BookedByKind,
    referral_id: UUID | None = None,
    mode: AppointmentMode = "IN_PERSON",
) -> AppointmentSchema:
    """Book a doctor slot atomically; raises SlotTaken on DB partial unique conflict."""
    assert_can_read_patient(db, actor, patient_id)

    profile = db.scalar(select(DoctorProfile).where(DoctorProfile.user_id == doctor_user_id))
    if profile is None:
        raise NotFound("Doctor not found.")
    if profile.verification_status != "APPROVED":
        raise DoctorNotVerified("Selected doctor is not verified.")

    slot_start_utc = _ensure_utc(slot_start)
    duration_min = _slot_duration_minutes(db, doctor_user_id, slot_start_utc)
    slot_end_utc = slot_start_utc + timedelta(minutes=duration_min)

    appt = AppointmentModel(
        patient_id=patient_id,
        doctor_user_id=doctor_user_id,
        facility_id=profile.facility_id,
        slot_start=slot_start_utc,
        slot_end=slot_end_utc,
        mode=mode,
        status="BOOKED",
        reason=reason,
        booked_by_kind=booked_by_kind,
        booked_by_user_id=actor.user_id,
        referral_id=referral_id,
        confirmation_status="PENDING",
    )

    try:
        with db.begin_nested():
            db.add(appt)
            db.flush()
    except IntegrityError as exc:
        raise SlotTaken("Selected appointment slot is already booked.") from exc

    events_service.emit(
        db,
        "APPOINTMENT_BOOKED",
        {
            "appointment_id": str(appt.id),
            "patient_id": str(patient_id),
            "doctor_user_id": str(doctor_user_id),
            "booked_by_kind": booked_by_kind,
        },
    )
    return _to_appointment_dto(db, appt)


def list_for_patient(
    db: Session, actor: Actor, patient_id: UUID, upcoming_only: bool = True
) -> list[AppointmentSchema]:
    """List appointments for a patient (enforcing patient read authorization)."""
    assert_can_read_patient(db, actor, patient_id)
    stmt = select(AppointmentModel).where(
        AppointmentModel.patient_id == patient_id,
        AppointmentModel.deleted_at.is_(None),
    )
    if upcoming_only:
        stmt = stmt.where(
            AppointmentModel.status != "CANCELLED",
            AppointmentModel.slot_end >= utcnow(),
        )
    rows = db.scalars(stmt.order_by(AppointmentModel.slot_start.asc())).all()
    return [_to_appointment_dto(db, r) for r in rows]


def list_for_citizen_user(db: Session, actor: Actor) -> list[AppointmentSchema]:
    """List all appointments for patients owned by or guarded by the citizen actor."""
    if actor.user_id is None:
        return []
    own_patient_ids = db.scalars(
        select(Patient.id).where(
            Patient.owner_user_id == actor.user_id,
            Patient.deleted_at.is_(None),
        )
    ).all()
    dep_patient_ids = (
        db.scalars(
            select(Patient.id).where(
                Patient.guardian_patient_id.in_(own_patient_ids),
                Patient.deleted_at.is_(None),
            )
        ).all()
        if own_patient_ids
        else []
    )
    patient_ids = list({*own_patient_ids, *dep_patient_ids})
    if not patient_ids:
        return []
    rows = db.scalars(
        select(AppointmentModel)
        .where(
            AppointmentModel.patient_id.in_(patient_ids),
            AppointmentModel.deleted_at.is_(None),
        )
        .order_by(AppointmentModel.slot_start.asc())
    ).all()
    return [_to_appointment_dto(db, r) for r in rows]


def list_doctor_appointments(
    db: Session, actor: Actor, target_date: date | None = None
) -> list[AppointmentSchema]:
    """List appointments for an approved doctor (filtered to IST calendar date if given)."""
    if actor.user_id is None:
        return []
    stmt = select(AppointmentModel).where(
        AppointmentModel.doctor_user_id == actor.user_id,
        AppointmentModel.status != "CANCELLED",
        AppointmentModel.deleted_at.is_(None),
    )
    if target_date is not None:
        start_utc = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(UTC)
        end_utc = datetime.combine(target_date, time.max, tzinfo=IST).astimezone(UTC)
        stmt = stmt.where(
            and_(
                AppointmentModel.slot_start >= start_utc,
                AppointmentModel.slot_start <= end_utc,
            )
        )
    rows = db.scalars(stmt.order_by(AppointmentModel.slot_start.asc())).all()
    return [_to_appointment_dto(db, r) for r in rows]


def list_for_doctor_today(db: Session, actor: Actor) -> list[AppointmentSchema]:
    """Return today's (IST) non-cancelled appointments for the authenticated doctor."""
    return list_doctor_appointments(db, actor, target_date=today_ist())


def cancel_appointment(
    db: Session, actor: Actor, appointment_id: UUID, reason: str | None = None
) -> AppointmentSchema:
    """Cancel an appointment (by booker, citizen owner, ASHA in scope, or doctor)."""
    appt = db.scalar(
        select(AppointmentModel).where(
            AppointmentModel.id == appointment_id,
            AppointmentModel.deleted_at.is_(None),
        )
    )
    if appt is None:
        raise NotFound("Appointment not found.")

    if actor.role == "doctor":
        if appt.doctor_user_id != actor.user_id:
            raise NotFound("Appointment not found.")
    elif (
        actor.role not in ("system",)
        and not can_read_patient(db, actor, appt.patient_id)
        and (actor.user_id is None or appt.booked_by_user_id != actor.user_id)
    ):
        raise NotFound("Appointment not found.")

    if appt.status == "COMPLETED":
        raise Conflict("Completed appointment cannot be cancelled.")
    if appt.status != "CANCELLED":
        appt.status = "CANCELLED"
        db.flush()
        events_service.emit(
            db,
            "APPOINTMENT_CANCELLED",
            {
                "appointment_id": str(appt.id),
                "patient_id": str(appt.patient_id),
                "reason": reason,
            },
        )
    return _to_appointment_dto(db, appt)


def reschedule_appointment(
    db: Session,
    actor: Actor,
    appointment_id: UUID,
    new_slot_start: datetime,
    reason: str | None = None,
) -> AppointmentSchema:
    """Reschedule an appointment to a new slot atomically; raises SlotTaken on race."""
    appt = db.scalar(
        select(AppointmentModel).where(
            AppointmentModel.id == appointment_id,
            AppointmentModel.deleted_at.is_(None),
        )
    )
    if appt is None:
        raise NotFound("Appointment not found.")

    if actor.role not in ("system",) and (
        not can_read_patient(db, actor, appt.patient_id)
        and (actor.user_id is None or appt.booked_by_user_id != actor.user_id)
    ):
        raise NotFound("Appointment not found.")

    if appt.status in ("CANCELLED", "COMPLETED"):
        raise Conflict(f"Cannot reschedule an appointment in status {appt.status}.")

    slot_start_utc = _ensure_utc(new_slot_start)
    duration_min = _slot_duration_minutes(db, appt.doctor_user_id, slot_start_utc)
    slot_end_utc = slot_start_utc + timedelta(minutes=duration_min)

    try:
        with db.begin_nested():
            appt.slot_start = slot_start_utc
            appt.slot_end = slot_end_utc
            appt.status = "BOOKED"
            appt.confirmation_status = "PENDING"
            if reason:
                appt.reason = reason
            db.flush()
    except IntegrityError as exc:
        raise SlotTaken("Requested new appointment slot is already booked.") from exc

    events_service.emit(
        db,
        "APPOINTMENT_RESCHEDULED",
        {
            "appointment_id": str(appt.id),
            "patient_id": str(appt.patient_id),
            "new_slot_start": slot_start_utc.isoformat(),
            "reason": reason,
        },
    )
    return _to_appointment_dto(db, appt)


def update_appointment_status(
    db: Session,
    actor: Actor,
    appointment_id: UUID,
    status: Literal["CHECKED_IN", "COMPLETED", "NO_SHOW"],
) -> AppointmentSchema:
    """Update appointment clinical workflow status by its assigned doctor."""
    appt = db.scalar(
        select(AppointmentModel).where(
            AppointmentModel.id == appointment_id,
            AppointmentModel.deleted_at.is_(None),
        )
    )
    if appt is None or appt.doctor_user_id != actor.user_id:
        raise NotFound("Appointment not found.")
    if appt.status == "CANCELLED":
        raise Conflict("Cannot update a cancelled appointment.")

    appt.status = status
    db.flush()
    return _to_appointment_dto(db, appt)
