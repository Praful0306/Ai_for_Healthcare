"""Appointments and doctor availability API router (B3-B12)."""

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    Appointment,
    AppointmentStatusUpdate,
    AvailabilityRule,
    BookAppointmentRequest,
    BookedByKind,
    CancelRequest,
    DoctorPublic,
    PutAvailabilityRequest,
    RequestCallRequest,
    RescheduleRequest,
    Slot,
    VoiceCall,
)
from app.db.session import get_db
from app.intelligence.voice import calls as voice_calls
from app.modules.appointments import service as appointments_service

router = APIRouter(tags=["appointments"])


@router.get("/doctors", response_model=list[DoctorPublic])
def list_doctors(
    specialization: str | None = Query(default=None),
    practice_type: str | None = Query(default=None),
    language: str | None = Query(default=None),
    district: str | None = Query(default=None),
    _actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> list[DoctorPublic]:
    """B3: List approved doctors filterable by specialization, practice type, language, district."""
    return appointments_service.list_public_doctors(
        db,
        specialization=specialization,
        practice_type=practice_type,
        language=language,
        district=district,
    )


@router.get("/doctors/{user_id}/slots", response_model=list[Slot])
def get_doctor_slots(
    user_id: UUID,
    slot_date: date = Query(..., alias="date"),
    _actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> list[Slot]:
    """B4: Generate available future IST slots for an approved doctor on a date."""
    return appointments_service.get_doctor_slots(db, user_id, slot_date)


@router.post("/appointments", response_model=Appointment)
def book_appointment(
    body: BookAppointmentRequest,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> Appointment:
    """B5: Book an appointment slot atomically."""
    booked_by: BookedByKind = "CITIZEN" if actor.role == "citizen" else "ASHA"
    return appointments_service.book(
        db,
        actor,
        body.patient_id,
        body.doctor_user_id,
        body.slot_start,
        body.reason,
        booked_by,
        referral_id=body.referral_id,
        mode=body.mode,
    )


@router.get("/me/appointments", response_model=list[Appointment])
def my_appointments(
    actor: Actor = Depends(require_role("citizen")),
    db: Session = Depends(get_db),
) -> list[Appointment]:
    """B6: List appointments for the authenticated citizen and their dependents."""
    return appointments_service.list_for_citizen_user(db, actor)


@router.get("/doctor/appointments", response_model=list[Appointment])
def doctor_appointments(
    slot_date: date | None = Query(default=None, alias="date"),
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Appointment]:
    """B7: List appointments for the authenticated approved doctor."""
    return appointments_service.list_doctor_appointments(db, actor, target_date=slot_date)


@router.post("/appointments/{appointment_id}/cancel", response_model=Appointment)
def cancel_appointment(
    appointment_id: UUID,
    body: CancelRequest | None = None,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor")),
    db: Session = Depends(get_db),
) -> Appointment:
    """B8: Cancel an appointment."""
    reason = body.reason if body is not None else None
    return appointments_service.cancel_appointment(db, actor, appointment_id, reason=reason)


@router.post("/appointments/{appointment_id}/reschedule", response_model=Appointment)
def reschedule_appointment(
    appointment_id: UUID,
    body: RescheduleRequest,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> Appointment:
    """B9: Reschedule an appointment to a new slot."""
    return appointments_service.reschedule_appointment(
        db, actor, appointment_id, body.new_slot_start, reason=body.reason
    )


@router.patch("/appointments/{appointment_id}", response_model=Appointment)
def update_appointment_status(
    appointment_id: UUID,
    body: AppointmentStatusUpdate,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Appointment:
    """B10: Update appointment check-in / completed / no-show status."""
    return appointments_service.update_appointment_status(db, actor, appointment_id, body.status)


@router.get("/doctor/availability", response_model=list[AvailabilityRule])
def get_doctor_availability(
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[AvailabilityRule]:
    """B11a: Fetch weekly availability rules for the authenticated approved doctor."""
    if actor.user_id is None:
        return []
    return appointments_service.get_availability(db, actor.user_id)


@router.put("/doctor/availability", response_model=list[AvailabilityRule])
def put_doctor_availability(
    body: PutAvailabilityRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[AvailabilityRule]:
    """B11b: Replace weekly availability rules for the authenticated approved doctor."""
    return appointments_service.put_availability(db, actor, body.rules)


@router.post("/appointments/request-call", response_model=VoiceCall)
def request_booking_call(
    body: RequestCallRequest,
    actor: Actor = Depends(require_role("citizen")),
    db: Session = Depends(get_db),
) -> VoiceCall:
    """B12: Request an AI booking phone call for a citizen patient."""
    return voice_calls.request_booking_call(
        db, actor, patient_id=body.patient_id, purpose=body.purpose
    )
