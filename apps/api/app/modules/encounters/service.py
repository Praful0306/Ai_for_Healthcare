"""Observations, encounters, triage evaluation, review, and ASHA Today services."""

from __future__ import annotations

from datetime import timedelta
from typing import cast
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient, assert_can_write_clinical
from app.authz.redaction import patient_to_dto, redact_triage_for_role
from app.contracts.schemas import (
    OBSERVATION_UNITS,
    AshaToday,
    CreateEncounterRequest,
    EncounterType,
    Lang,
    ObservationCode,
    ObservationInput,
    ObservationSource,
    ReviewRequest,
    RiskLevel,
    Role,
    Sex,
    TriageInput,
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
    TriageAssessment as TriageAssessmentSchema,
)
from app.core.errors import NotFound, ValidationErr
from app.core.time import today_ist, utcnow
from app.intelligence.public import evaluate_triage
from app.modules.audit import service as audit_service
from app.modules.auth.models import AshaVillage, User
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.facilities.models import Village
from app.modules.notifications.models import Notification
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral
from app.modules.referrals.service import referral_to_dto
from app.modules.tasks import service as tasks_service


def _obs_to_dto(db: Session, row: Observation) -> ObservationSchema:
    rec_name = db.scalar(select(User.full_name).where(User.id == row.recorded_by_user_id))
    return ObservationSchema(
        id=row.id,
        patient_id=row.patient_id,
        encounter_id=row.encounter_id,
        code=cast(ObservationCode, row.code),
        value_num=row.value_num,
        value_text=row.value_text,
        unit=row.unit,
        observed_at=row.observed_at,
        source=cast(ObservationSource, row.source),
        recorded_by_name=rec_name,
    )


def list_observations(
    db: Session, actor: Actor, patient_id: UUID, *, code: str | None = None
) -> list[ObservationSchema]:
    """List observations for an accessible patient."""
    assert_can_read_patient(db, actor, patient_id)
    stmt = select(Observation).where(
        Observation.patient_id == patient_id, Observation.deleted_at.is_(None)
    )
    if code:
        stmt = stmt.where(Observation.code == code.strip())
    rows = db.scalars(stmt.order_by(Observation.observed_at.desc()).limit(200)).all()
    return [_obs_to_dto(db, r) for r in rows]


def record_observations(
    db: Session, actor: Actor, patient_id: UUID, items: list[ObservationInput]
) -> list[ObservationSchema]:
    """Record observations for a patient (citizen self, ASHA scope, or doctor grant)."""
    assert_can_read_patient(db, actor, patient_id)
    if actor.user_id is None:
        raise ValidationErr("User ID required.")
    now = utcnow()
    created: list[Observation] = []
    for item in items:
        if item.value_num is None and item.value_text is None:
            raise ValidationErr(f"Observation '{item.code}' requires value_num or value_text.")
        unit = item.unit or OBSERVATION_UNITS.get(item.code, "")
        obs = Observation(
            patient_id=patient_id,
            encounter_id=None,
            code=item.code,
            value_num=item.value_num,
            value_text=item.value_text,
            unit=unit,
            observed_at=item.observed_at or now,
            source=item.source,
            recorded_by_user_id=actor.user_id,
            created_by=actor.user_id,
        )
        db.add(obs)
        created.append(obs)
    db.flush()
    if actor.role != "citizen":
        audit_service.log(
            db, actor, "OBSERVATIONS_RECORDED", "patient", str(patient_id), patient_id=patient_id
        )
    return [_obs_to_dto(db, r) for r in created]


def _patient_age(patient: Patient) -> int | None:
    if patient.age_years is not None:
        return patient.age_years
    if patient.dob is not None:
        today = today_ist()
        return (
            today.year
            - patient.dob.year
            - ((today.month, today.day) < (patient.dob.month, patient.dob.day))
        )
    return None


def _triage_result_from_row(row: TriageAssessment) -> TriageResult:
    return TriageResult(
        rules_version=row.rules_version,
        risk=cast(RiskLevel, row.risk),
        refer=row.refer,
        recommended_urgency=cast(Urgency, row.recommended_urgency),
        red_flags=list(row.red_flags),
        conditions=[],
        advice_key=row.advice_key,
        advice_text=row.advice_text,
        asha_actions=list(row.asha_actions),
        asha_kit_medicines=list(row.asha_kit_medicines),
        self_care=list(row.self_care),
        call_108=row.call_108,
        disclaimer=row.disclaimer,
        llm_explanation=None,
    )


def create_encounter(db: Session, actor: Actor, body: CreateEncounterRequest) -> EncounterSchema:
    """Create a clinical encounter, save observations, and run deterministic triage."""
    assert_can_write_clinical(db, actor, body.patient_id)
    if actor.user_id is None:
        raise ValidationErr("User ID required.")

    patient = db.get(Patient, body.patient_id)
    if patient is None:
        raise NotFound("Patient not found.")

    occurred_at = body.occurred_at or utcnow()
    enc = Encounter(
        patient_id=body.patient_id,
        type=body.type,
        performed_by_user_id=actor.user_id,
        facility_id=body.facility_id,
        occurred_at=occurred_at,
        notes=body.notes,
        symptoms=list(body.symptoms),
        symptom_duration_days=body.symptom_duration_days,
        created_by=actor.user_id,
    )
    db.add(enc)
    db.flush()

    obs_rows: list[Observation] = []
    vitals_map: dict[ObservationCode, float] = {}
    for item in body.observations:
        unit = item.unit or OBSERVATION_UNITS.get(item.code, "")
        obs = Observation(
            patient_id=body.patient_id,
            encounter_id=enc.id,
            code=item.code,
            value_num=item.value_num,
            value_text=item.value_text,
            unit=unit,
            observed_at=item.observed_at or occurred_at,
            source=item.source,
            recorded_by_user_id=actor.user_id,
            created_by=actor.user_id,
        )
        db.add(obs)
        obs_rows.append(obs)
        if item.value_num is not None:
            vitals_map[item.code] = item.value_num
    db.flush()

    triage_input = TriageInput(
        patient_id=patient.id,
        age_years=_patient_age(patient),
        sex=cast(Sex, patient.sex),
        is_pregnant=patient.is_pregnant,
        gestation_weeks=patient.gestation_weeks,
        symptoms=body.symptoms,
        symptom_duration_days=body.symptom_duration_days,
        vitals=vitals_map,
        notes=body.notes,
        language=cast(Lang, patient.preferred_language),
    )
    triage_res = evaluate_triage(triage_input)
    review_status = "PENDING" if triage_res.risk in ("HIGH", "EMERGENCY") else "NOT_REQUIRED"

    triage_row = TriageAssessment(
        patient_id=patient.id,
        encounter_id=enc.id,
        inputs_snapshot=triage_input.model_dump(mode="json"),
        rules_version=triage_res.rules_version,
        risk=triage_res.risk,
        red_flags=list(triage_res.red_flags),
        conditions=[c.model_dump(mode="json") for c in triage_res.conditions],
        advice_key=triage_res.advice_key,
        advice_text=triage_res.advice_text,
        refer=triage_res.refer,
        recommended_urgency=triage_res.recommended_urgency,
        asha_actions=list(triage_res.asha_actions),
        asha_kit_medicines=list(triage_res.asha_kit_medicines),
        self_care=list(triage_res.self_care),
        call_108=triage_res.call_108,
        disclaimer=triage_res.disclaimer,
        review_status=review_status,
        created_by=actor.user_id,
    )
    db.add(triage_row)
    db.flush()

    audit_service.log(
        db,
        actor,
        "ENCOUNTER_CREATED",
        "encounter",
        str(enc.id),
        patient_id=patient.id,
        metadata={"risk": triage_res.risk, "review_status": review_status},
    )

    performer = db.get(User, actor.user_id)
    return EncounterSchema(
        id=enc.id,
        patient_id=enc.patient_id,
        type=cast(EncounterType, enc.type),
        performed_by_user_id=enc.performed_by_user_id,
        performed_by_name=performer.full_name if performer else actor.role,
        performed_by_role=cast(Role, performer.role if performer else actor.role),
        facility_id=enc.facility_id,
        occurred_at=enc.occurred_at,
        notes=enc.notes,
        observations=[_obs_to_dto(db, o) for o in obs_rows],
        triage=triage_res,
        triage_id=triage_row.id,
        created_at=enc.created_at,
    )


def list_encounters(db: Session, actor: Actor, patient_id: UUID) -> list[EncounterSchema]:
    """List encounters for an accessible patient."""
    assert_can_read_patient(db, actor, patient_id)
    if actor.role != "citizen":
        audit_service.log(
            db, actor, "PATIENT_VIEW", "encounter_list", str(patient_id), patient_id=patient_id
        )
    rows = db.scalars(
        select(Encounter)
        .where(Encounter.patient_id == patient_id, Encounter.deleted_at.is_(None))
        .order_by(Encounter.occurred_at.desc())
        .limit(50)
    ).all()

    out: list[EncounterSchema] = []
    for e in rows:
        perf = db.get(User, e.performed_by_user_id)
        obs = db.scalars(
            select(Observation).where(
                Observation.encounter_id == e.id, Observation.deleted_at.is_(None)
            )
        ).all()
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
                observations=[_obs_to_dto(db, o) for o in obs],
                triage=_triage_result_from_row(tri) if tri else None,
                triage_id=tri.id if tri else None,
                created_at=e.created_at,
            )
        )
    return out


def review_triage(
    db: Session, actor: Actor, triage_id: UUID, body: ReviewRequest
) -> TriageAssessmentSchema:
    """Doctor review of a triage assessment (requires active grant)."""
    row = db.get(TriageAssessment, triage_id)
    if row is None or row.deleted_at is not None:
        raise NotFound("Triage assessment not found.")
    assert_can_write_clinical(db, actor, row.patient_id)

    row.review_status = body.decision
    row.reviewer_user_id = actor.user_id
    row.reviewer_notes = body.notes
    row.reviewed_at = utcnow()
    if body.override_risk is not None:
        row.risk = body.override_risk
    row.version += 1
    db.flush()

    if body.follow_up_in_days is not None:
        patient = db.get(Patient, row.patient_id)
        if patient and (patient.assigned_asha_user_id or patient.registered_by):
            assignee = patient.assigned_asha_user_id or patient.registered_by
            assert assignee is not None
            tasks_service.create_task(
                db,
                assignee_user_id=assignee,
                patient_id=patient.id,
                type="FOLLOW_UP",
                title=f"Doctor triage review follow-up for {patient.full_name}",
                due_date=today_ist() + timedelta(days=body.follow_up_in_days),
                priority=1 if row.risk in ("HIGH", "EMERGENCY") else 2,
                source="DOCTOR",
                source_ref=f"triage_review:{row.id}",
            )

    audit_service.log(
        db,
        actor,
        "TRIAGE_REVIEWED",
        "triage_assessment",
        str(row.id),
        patient_id=row.patient_id,
        metadata={"decision": body.decision},
    )
    patient = db.get(Patient, row.patient_id)
    rev = db.get(User, actor.user_id) if actor.user_id else None
    return redact_triage_for_role(
        row,
        patient_name=patient.full_name if patient else None,
        patient_health_id=patient.health_id if patient else None,
        reviewed_by_name=rev.full_name if rev else None,
        actor_role=actor.role,
    )


def get_asha_today(db: Session, actor: Actor) -> AshaToday:
    """Return ASHA Today plan: pending tasks, high-risk patients, recent referrals, unread."""
    if actor.user_id is None:
        return AshaToday()

    tasks = tasks_service.list_for_asha(db, actor, status="PENDING")
    in_village = (
        select(AshaVillage.village_id)
        .where(AshaVillage.asha_user_id == actor.user_id)
        .scalar_subquery()
    )
    hr_subq = (
        select(TriageAssessment.patient_id)
        .where(TriageAssessment.risk.in_(["HIGH", "EMERGENCY"]))
        .scalar_subquery()
    )
    hr_patients = db.scalars(
        select(Patient)
        .where(
            Patient.deleted_at.is_(None),
            or_(
                Patient.assigned_asha_user_id == actor.user_id,
                Patient.registered_by == actor.user_id,
                Patient.village_id.in_(in_village),
            ),
            or_(Patient.is_pregnant.is_(True), Patient.id.in_(hr_subq)),
        )
        .order_by(Patient.updated_at.desc())
        .limit(20)
    ).all()
    v_ids = {p.village_id for p in hr_patients}
    v_map = (
        dict(db.execute(select(Village.id, Village.name).where(Village.id.in_(v_ids))).all())
        if v_ids
        else {}
    )

    refs = db.scalars(
        select(Referral)
        .where(Referral.from_user_id == actor.user_id, Referral.deleted_at.is_(None))
        .order_by(Referral.created_at.desc())
        .limit(10)
    ).all()
    unread = int(
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == actor.user_id, Notification.read_at.is_(None)
            )
        )
        or 0
    )

    return AshaToday(
        tasks=tasks,
        high_risk_patients=[
            patient_to_dto(p, village_name=v_map.get(p.village_id)) for p in hr_patients
        ],
        recent_referrals=[referral_to_dto(db, r) for r in refs],
        unread_notifications=unread,
    )
