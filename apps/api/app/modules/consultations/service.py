"""Consultation and prescription signing services (A51, A52)."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient, assert_can_write_clinical
from app.authz.redaction import redact_consultation_for_role
from app.contracts.schemas import (
    Consultation as ConsultationSchema,
)
from app.contracts.schemas import (
    ConsultationAshaView,
    CreateConsultationRequest,
)
from app.core.errors import ValidationErr
from app.core.time import utcnow
from app.modules.audit import service as audit_service
from app.modules.auth.models import DoctorProfile, User
from app.modules.consultations.models import Consultation
from app.modules.events import service as events_service
from app.modules.referrals.models import Referral


def create_consultation(
    db: Session, actor: Actor, body: CreateConsultationRequest
) -> ConsultationSchema:
    """Sign a clinical consultation + prescription under an active doctor grant."""
    assert_can_write_clinical(db, actor, body.patient_id)
    if actor.user_id is None:
        raise ValidationErr("User ID required.")

    now = utcnow()
    cons = Consultation(
        patient_id=body.patient_id,
        doctor_user_id=actor.user_id,
        referral_id=body.referral_id,
        appointment_id=body.appointment_id,
        subjective=body.subjective.strip(),
        objective=body.objective.strip(),
        assessment=body.assessment.strip(),
        plan=body.plan.strip(),
        diagnosis_text=body.diagnosis_text.strip(),
        advice_for_asha=body.advice_for_asha.strip() if body.advice_for_asha else None,
        follow_up_date=body.follow_up_date,
        prescription=[item.model_dump(mode="json") for item in body.prescription],
        signed_at=now,
        created_by=actor.user_id,
    )
    db.add(cons)
    db.flush()

    if body.referral_id is not None:
        ref = db.get(Referral, body.referral_id)
        if ref is not None and ref.status not in ("CLOSED", "CANCELLED"):
            ref.status = "SEEN"
            ref.version += 1

    events_service.emit(
        db,
        "CONSULTATION_SIGNED",
        {
            "consultation_id": str(cons.id),
            "follow_up_date": body.follow_up_date.isoformat() if body.follow_up_date else None,
            "book_follow_up": body.book_follow_up,
        },
    )
    audit_service.log(
        db,
        actor,
        "CONSULTATION_SIGNED",
        "consultation",
        str(cons.id),
        patient_id=body.patient_id,
    )

    doc = db.get(User, actor.user_id)
    dp = db.get(DoctorProfile, actor.user_id)
    dto = redact_consultation_for_role(
        cons,
        doctor_name=doc.full_name if doc else "Doctor",
        doctor_reg_number=dp.registration_number if dp else None,
        actor_role="doctor",
    )
    assert isinstance(dto, ConsultationSchema)
    return dto


def list_patient_consultations(
    db: Session, actor: Actor, patient_id: UUID
) -> list[ConsultationSchema | ConsultationAshaView]:
    """List consultations for an accessible patient, shaped by caller role."""
    assert_can_read_patient(db, actor, patient_id)
    if actor.role != "citizen":
        audit_service.log(
            db,
            actor,
            "PATIENT_VIEW",
            "consultation_list",
            str(patient_id),
            patient_id=patient_id,
        )
    rows = db.scalars(
        select(Consultation)
        .where(Consultation.patient_id == patient_id, Consultation.deleted_at.is_(None))
        .order_by(Consultation.signed_at.desc())
        .limit(50)
    ).all()

    out: list[ConsultationSchema | ConsultationAshaView] = []
    for c in rows:
        doc = db.get(User, c.doctor_user_id)
        dp = db.get(DoctorProfile, c.doctor_user_id)
        out.append(
            redact_consultation_for_role(
                c,
                doctor_name=doc.full_name if doc else "Doctor",
                doctor_reg_number=dp.registration_number if dp else None,
                actor_role=actor.role,
            )
        )
    return out
