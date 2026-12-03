"""Patient registration, lookup, update, and summary services."""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.authz.redaction import patient_preferences_dto, patient_to_dto
from app.contracts.schemas import (
    CreatePatientRequest,
    PatientSummary,
    Preferences,
    UpdatePatientRequest,
)
from app.contracts.schemas import (
    Patient as PatientSchema,
)
from app.core.errors import Forbidden, NotFound, ValidationErr
from app.core.ids import generate_public_code
from app.core.time import utcnow
from app.modules.audit import service as audit_service
from app.modules.auth.helpers import normalize_phone
from app.modules.auth.models import AshaProfile, AshaVillage
from app.modules.events import service as events_service
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient


@dataclass(frozen=True)
class PatientContact:
    """Minimal contact and preference bundle used by automation and voice sessions."""

    patient_id: UUID
    first_name: str
    phone: str | None
    preferences: Preferences
    owner_user_id: UUID | None
    assigned_asha_user_id: UUID | None
    facility_name: str | None


def get_contact(db: Session, patient_id: UUID) -> PatientContact:
    """Fetch patient contact and preferences (system/voice sessions only)."""
    patient = db.scalar(
        select(Patient).where(Patient.id == patient_id, Patient.deleted_at.is_(None))
    )
    if patient is None:
        raise NotFound("Patient not found.")

    facility_name: str | None = None
    if patient.assigned_asha_user_id is not None:
        facility_name = db.scalar(
            select(Facility.name)
            .join(AshaProfile, AshaProfile.phc_facility_id == Facility.id)
            .where(AshaProfile.user_id == patient.assigned_asha_user_id)
        )

    first_name = patient.full_name.strip().split()[0] if patient.full_name.strip() else "Patient"
    return PatientContact(
        patient_id=patient.id,
        first_name=first_name,
        phone=patient.phone,
        preferences=patient_preferences_dto(patient),
        owner_user_id=patient.owner_user_id,
        assigned_asha_user_id=patient.assigned_asha_user_id,
        facility_name=facility_name,
    )


def _to_dtos(db: Session, rows: list[Patient]) -> list[PatientSchema]:
    if not rows:
        return []
    v_ids = {p.village_id for p in rows}
    v_map = dict(db.execute(select(Village.id, Village.name).where(Village.id.in_(v_ids))).all())
    return [patient_to_dto(p, village_name=v_map.get(p.village_id)) for p in rows]


def list_my_patients(db: Session, actor: Actor) -> list[PatientSchema]:
    """Return citizen's self and dependent patient records."""
    if actor.user_id is None:
        return []
    self_ids = select(Patient.id).where(
        Patient.owner_user_id == actor.user_id,
        Patient.deleted_at.is_(None),
    )
    rows = db.scalars(
        select(Patient)
        .where(
            Patient.deleted_at.is_(None),
            or_(
                Patient.owner_user_id == actor.user_id,
                Patient.guardian_patient_id.in_(self_ids),
            ),
        )
        .order_by(Patient.created_at.asc())
    ).all()
    return _to_dtos(db, list(rows))


def _create_patient_row(
    db: Session,
    *,
    actor: Actor,
    body: CreatePatientRequest,
    owner_user_id: UUID | None,
    guardian_patient_id: UUID | None,
    assigned_asha_user_id: UUID | None,
) -> PatientSchema:
    village = db.get(Village, body.village_id)
    if village is None:
        raise NotFound("Village not found.")
    if body.gestation_weeks is not None and not body.is_pregnant:
        raise ValidationErr("gestation_weeks requires is_pregnant=true.")

    patient = Patient(
        health_id=generate_public_code("SH"),
        owner_user_id=owner_user_id,
        guardian_patient_id=guardian_patient_id,
        full_name=body.full_name.strip(),
        dob=body.dob,
        age_years=body.age_years,
        sex=body.sex,
        phone=normalize_phone(body.phone),
        blood_group=body.blood_group,
        village_id=body.village_id,
        allergies=list(body.allergies),
        chronic_conditions=list(body.chronic_conditions),
        current_medications=list(body.current_medications),
        is_pregnant=body.is_pregnant,
        gestation_weeks=body.gestation_weeks,
        emergency_contact=body.emergency_contact,
        assigned_asha_user_id=assigned_asha_user_id,
        registered_by=actor.user_id,
        created_by=actor.user_id,
        preferred_language=body.preferred_language,
        has_smartphone=body.has_smartphone,
        allow_ai_calls=body.allow_ai_calls,
        allow_ai_calls_at=utcnow() if body.allow_ai_calls else None,
    )
    db.add(patient)
    db.flush()
    events_service.emit(db, "PATIENT_REGISTERED", {"patient_id": str(patient.id)})
    audit_service.log(
        db, actor, "PATIENT_CREATED", "patient", str(patient.id), patient_id=patient.id
    )
    return patient_to_dto(patient, village_name=village.name)


def create_dependent(db: Session, actor: Actor, body: CreatePatientRequest) -> PatientSchema:
    """Create a dependent patient under the citizen's self-patient."""
    if actor.user_id is None:
        raise Forbidden()
    self_patient = db.scalar(
        select(Patient).where(
            Patient.owner_user_id == actor.user_id,
            Patient.guardian_patient_id.is_(None),
            Patient.deleted_at.is_(None),
        )
    )
    if self_patient is None:
        raise ValidationErr("Complete citizen onboarding before adding dependents.")
    return _create_patient_row(
        db,
        actor=actor,
        body=body,
        owner_user_id=actor.user_id,
        guardian_patient_id=self_patient.id,
        assigned_asha_user_id=self_patient.assigned_asha_user_id,
    )


def create_asha_patient(db: Session, actor: Actor, body: CreatePatientRequest) -> PatientSchema:
    """Register a patient by an ASHA worker within her assigned village scope."""
    if actor.user_id is None:
        raise Forbidden()
    assigned = db.scalar(
        select(AshaVillage.village_id).where(
            AshaVillage.asha_user_id == actor.user_id,
            AshaVillage.village_id == body.village_id,
        )
    )
    if assigned is None:
        raise Forbidden("You can only register patients in your assigned villages.")
    return _create_patient_row(
        db,
        actor=actor,
        body=body,
        owner_user_id=None,
        guardian_patient_id=None,
        assigned_asha_user_id=actor.user_id,
    )


def list_asha_patients(
    db: Session,
    actor: Actor,
    *,
    q: str | None = None,
    village_id: UUID | None = None,
) -> list[PatientSchema]:
    """Search patients in the authenticated ASHA's scope."""
    if actor.user_id is None:
        return []
    in_village = (
        select(AshaVillage.village_id)
        .where(AshaVillage.asha_user_id == actor.user_id)
        .scalar_subquery()
    )
    stmt = select(Patient).where(
        Patient.deleted_at.is_(None),
        or_(
            Patient.assigned_asha_user_id == actor.user_id,
            Patient.registered_by == actor.user_id,
            Patient.village_id.in_(in_village),
        ),
    )
    if village_id is not None:
        stmt = stmt.where(Patient.village_id == village_id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(or_(Patient.full_name.ilike(term), Patient.health_id.ilike(term)))

    rows = db.scalars(stmt.order_by(Patient.updated_at.desc()).limit(100)).all()
    return _to_dtos(db, list(rows))


def get_patient(db: Session, actor: Actor, patient_id: UUID) -> PatientSchema:
    """Get a single patient if in actor's scope (else 404)."""
    assert_can_read_patient(db, actor, patient_id)
    patient = db.get(Patient, patient_id)
    if patient is None or patient.deleted_at is not None:
        raise NotFound("Patient not found.")
    if actor.role != "citizen":
        audit_service.log(
            db, actor, "PATIENT_VIEW", "patient", str(patient.id), patient_id=patient.id
        )
    v_name = db.scalar(select(Village.name).where(Village.id == patient.village_id))
    return patient_to_dto(patient, village_name=v_name)


def update_patient(
    db: Session, actor: Actor, patient_id: UUID, body: UpdatePatientRequest
) -> PatientSchema:
    """Update demographic/clinical metadata on an accessible patient."""
    assert_can_read_patient(db, actor, patient_id)
    patient = db.get(Patient, patient_id)
    if patient is None or patient.deleted_at is not None:
        raise NotFound("Patient not found.")

    updates = body.model_dump(exclude_unset=True)
    if "phone" in updates:
        updates["phone"] = normalize_phone(updates["phone"])
    for field, val in updates.items():
        setattr(patient, field, val)
    patient.version += 1
    db.flush()

    audit_service.log(
        db, actor, "PATIENT_UPDATED", "patient", str(patient.id), patient_id=patient.id
    )
    v_name = db.scalar(select(Village.name).where(Village.id == patient.village_id))
    return patient_to_dto(patient, village_name=v_name)


def get_patient_summary(db: Session, actor: Actor, patient_id: UUID) -> PatientSummary:
    """Build role-shaped PatientSummary DTO (ASHA gets ConsultationAshaView)."""
    from app.modules.patients.summary import build_patient_summary

    return build_patient_summary(db, actor, patient_id)
