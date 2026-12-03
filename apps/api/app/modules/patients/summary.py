"""Role-shaped PatientSummary DTO assembly."""

from __future__ import annotations

from typing import cast
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.authz.redaction import patient_to_dto, redact_consultation_for_role
from app.contracts.schemas import (
    AccessGrant as AccessGrantSchema,
)
from app.contracts.schemas import (
    AccessGrantVia,
    Appointment,
    AshaRef,
    EncounterType,
    ObservationCode,
    ObservationSource,
    PatientSummary,
    RiskLevel,
    Role,
    TriageConditionMatch,
    TriageResult,
    Urgency,
)
from app.contracts.schemas import (
    Encounter as EncounterSchema,
)
from app.contracts.schemas import (
    Observation as ObservationSchema,
)
from app.contracts.schemas import (
    Referral as ReferralSchema,
)
from app.core.errors import NotFound
from app.core.logging import mask_phone
from app.core.time import utcnow
from app.modules.access.models import AccessGrant
from app.modules.audit import service as audit_service
from app.modules.auth.models import AshaVillage, DoctorProfile, User
from app.modules.consultations.models import Consultation
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.facilities.models import Village
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral
from app.modules.referrals.service import referral_to_dto


def _safe_upcoming_appointments(db: Session, actor: Actor, patient_id: UUID) -> list[Appointment]:
    from app.modules.appointments import service as appt_service

    return appt_service.list_for_patient(db, actor, patient_id, upcoming_only=True)


def _triage_result_from_row(t: TriageAssessment) -> TriageResult:
    matches = [TriageConditionMatch.model_validate(c) for c in t.conditions]
    return TriageResult(
        rules_version=t.rules_version,
        risk=cast(RiskLevel, t.risk),
        refer=t.refer,
        recommended_urgency=cast(Urgency, t.recommended_urgency),
        red_flags=list(t.red_flags),
        conditions=matches,
        advice_key=t.advice_key,
        advice_text=t.advice_text,
        asha_actions=list(t.asha_actions),
        asha_kit_medicines=list(t.asha_kit_medicines),
        self_care=list(t.self_care),
        call_108=t.call_108,
        disclaimer=t.disclaimer,
        llm_explanation=None,
    )


def _latest_vitals(db: Session, patient_id: UUID) -> list[ObservationSchema]:
    obs_rows = db.scalars(
        select(Observation)
        .where(Observation.patient_id == patient_id, Observation.deleted_at.is_(None))
        .order_by(Observation.observed_at.desc())
        .limit(50)
    ).all()
    latest: dict[str, ObservationSchema] = {}
    for o in obs_rows:
        if o.code not in latest:
            rec_name = db.scalar(select(User.full_name).where(User.id == o.recorded_by_user_id))
            latest[o.code] = ObservationSchema(
                id=o.id,
                patient_id=o.patient_id,
                encounter_id=o.encounter_id,
                code=cast(ObservationCode, o.code),
                value_num=o.value_num,
                value_text=o.value_text,
                unit=o.unit,
                observed_at=o.observed_at,
                source=cast(ObservationSource, o.source),
                recorded_by_name=rec_name,
            )
    return list(latest.values())


def _recent_encounters(db: Session, patient_id: UUID) -> list[EncounterSchema]:
    enc_rows = db.scalars(
        select(Encounter)
        .where(Encounter.patient_id == patient_id, Encounter.deleted_at.is_(None))
        .order_by(Encounter.occurred_at.desc())
        .limit(10)
    ).all()
    out: list[EncounterSchema] = []
    for e in enc_rows:
        perf = db.get(User, e.performed_by_user_id)
        tri = db.scalar(select(TriageAssessment).where(TriageAssessment.encounter_id == e.id))
        out.append(
            EncounterSchema(
                id=e.id,
                patient_id=e.patient_id,
                type=cast(EncounterType, e.type),
                performed_by_user_id=e.performed_by_user_id,
                performed_by_name=perf.full_name if perf else "Unknown",
                performed_by_role=cast(Role, perf.role if perf else "asha"),
                facility_id=e.facility_id,
                occurred_at=e.occurred_at,
                notes=e.notes,
                observations=[],
                triage=_triage_result_from_row(tri) if tri else None,
                triage_id=tri.id if tri else None,
                created_at=e.created_at,
            )
        )
    return out


def build_patient_summary(db: Session, actor: Actor, patient_id: UUID) -> PatientSummary:
    """Build role-shaped PatientSummary DTO (ASHA gets ConsultationAshaView)."""
    assert_can_read_patient(db, actor, patient_id)
    patient = db.get(Patient, patient_id)
    if patient is None or patient.deleted_at is not None:
        raise NotFound("Patient not found.")

    if actor.role != "citizen":
        audit_service.log(
            db, actor, "PATIENT_VIEW", "patient", str(patient.id), patient_id=patient.id
        )

    v_name = db.scalar(select(Village.name).where(Village.id == patient.village_id))
    cons_rows = db.scalars(
        select(Consultation)
        .where(Consultation.patient_id == patient_id, Consultation.deleted_at.is_(None))
        .order_by(Consultation.signed_at.desc())
        .limit(10)
    ).all()
    recent_consultations = []
    for c in cons_rows:
        doc = db.get(User, c.doctor_user_id)
        dp = db.get(DoctorProfile, c.doctor_user_id)
        recent_consultations.append(
            redact_consultation_for_role(
                c,
                doctor_name=doc.full_name if doc else "Doctor",
                doctor_reg_number=dp.registration_number if dp else None,
                actor_role=actor.role,
            )
        )

    ref_rows = db.scalars(
        select(Referral)
        .where(Referral.patient_id == patient_id, Referral.deleted_at.is_(None))
        .order_by(Referral.created_at.desc())
        .limit(10)
    ).all()
    referrals_dto: list[ReferralSchema] = [referral_to_dto(db, r) for r in ref_rows]

    assigned_asha: AshaRef | None = None
    if patient.assigned_asha_user_id is not None:
        asha_u = db.get(User, patient.assigned_asha_user_id)
        if asha_u is not None:
            v_names = list(
                db.scalars(
                    select(Village.name)
                    .join(AshaVillage, AshaVillage.village_id == Village.id)
                    .where(AshaVillage.asha_user_id == asha_u.id)
                ).all()
            )
            assigned_asha = AshaRef(
                user_id=asha_u.id,
                public_code=asha_u.public_code or "",
                full_name=asha_u.full_name,
                phone_masked=mask_phone(asha_u.phone),
                villages=v_names,
            )

    active_grant: AccessGrantSchema | None = None
    if actor.role == "doctor" and actor.user_id is not None:
        now = utcnow()
        g = db.scalar(
            select(AccessGrant)
            .where(
                AccessGrant.patient_id == patient_id,
                AccessGrant.doctor_user_id == actor.user_id,
                AccessGrant.revoked_at.is_(None),
                AccessGrant.starts_at <= now,
                AccessGrant.expires_at >= now,
            )
            .order_by(AccessGrant.expires_at.desc())
        )
        if g is not None:
            doc_u = db.get(User, g.doctor_user_id)
            active_grant = AccessGrantSchema(
                id=g.id,
                patient_id=g.patient_id,
                patient_name=patient.full_name,
                patient_health_id=patient.health_id,
                doctor_user_id=g.doctor_user_id,
                doctor_name=doc_u.full_name if doc_u else None,
                via=cast(AccessGrantVia, g.via),
                starts_at=g.starts_at,
                expires_at=g.expires_at,
                revoked_at=g.revoked_at,
                reason=g.reason,
            )

    return PatientSummary(
        patient=patient_to_dto(patient, village_name=v_name),
        latest_vitals=_latest_vitals(db, patient_id),
        recent_encounters=_recent_encounters(db, patient_id),
        recent_consultations=recent_consultations,
        referrals=referrals_dto,
        upcoming_appointments=_safe_upcoming_appointments(db, actor, patient_id),
        assigned_asha=assigned_asha,
        active_grant=active_grant,
    )
