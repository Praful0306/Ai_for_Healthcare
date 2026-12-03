"""Object-level patient authorization policies (always 404 for out-of-scope)."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, aliased

from app.authz.deps import Actor
from app.core.errors import Forbidden, NotFound
from app.core.time import utcnow
from app.db.b_models import VoiceCall
from app.modules.access.models import AccessGrant
from app.modules.auth.models import AshaVillage, DoctorProfile
from app.modules.patients.models import Patient


def can_read_patient(db: Session, actor: Actor, patient_id: UUID) -> bool:
    """Return True iff actor is authorized to read the given patient record."""
    exists_id = db.scalar(
        select(Patient.id).where(Patient.id == patient_id, Patient.deleted_at.is_(None))
    )
    if exists_id is None:
        return False

    if actor.role == "system":
        return True

    if actor.role == "voice":
        if actor.voice_call_id is None:
            return False
        call_patient = db.scalar(
            select(VoiceCall.patient_id).where(VoiceCall.id == actor.voice_call_id)
        )
        return call_patient == patient_id

    if actor.user_id is None:
        return False

    if actor.role == "citizen":
        guardian = aliased(Patient)
        match = db.scalar(
            select(Patient.id)
            .outerjoin(guardian, Patient.guardian_patient_id == guardian.id)
            .where(
                Patient.id == patient_id,
                Patient.deleted_at.is_(None),
                or_(
                    Patient.owner_user_id == actor.user_id,
                    guardian.owner_user_id == actor.user_id,
                ),
            )
        )
        return match is not None

    if actor.role == "asha":
        in_village = (
            select(AshaVillage.village_id)
            .where(AshaVillage.asha_user_id == actor.user_id)
            .scalar_subquery()
        )
        match = db.scalar(
            select(Patient.id).where(
                Patient.id == patient_id,
                Patient.deleted_at.is_(None),
                or_(
                    Patient.assigned_asha_user_id == actor.user_id,
                    Patient.registered_by == actor.user_id,
                    Patient.village_id.in_(in_village),
                ),
            )
        )
        return match is not None

    if actor.role == "doctor":
        now = utcnow()
        grant = db.scalar(
            select(AccessGrant.id).where(
                and_(
                    AccessGrant.patient_id == patient_id,
                    AccessGrant.doctor_user_id == actor.user_id,
                    AccessGrant.revoked_at.is_(None),
                    AccessGrant.starts_at <= now,
                    AccessGrant.expires_at >= now,
                )
            )
        )
        return grant is not None

    return False


def assert_can_read_patient(db: Session, actor: Actor, patient_id: UUID) -> None:
    """Assert actor can read patient, raising 404 NotFound if out of scope."""
    if not can_read_patient(db, actor, patient_id):
        raise NotFound("Patient not found.")


def assert_can_write_clinical(db: Session, actor: Actor, patient_id: UUID) -> None:
    """Assert actor can write clinical data for patient (404 out-of-scope, 403 bad role)."""
    assert_can_read_patient(db, actor, patient_id)
    if actor.role == "system":
        return
    if actor.role == "asha":
        return
    if actor.role == "doctor" and actor.user_id is not None:
        status = db.scalar(
            select(DoctorProfile.verification_status).where(DoctorProfile.user_id == actor.user_id)
        )
        if status == "APPROVED":
            return
    raise Forbidden("Not authorized to write clinical records for this patient.")
