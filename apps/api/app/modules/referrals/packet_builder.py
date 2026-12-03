"""Frozen referral packet snapshot builder."""

from __future__ import annotations

from collections import defaultdict
from typing import Any, cast
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.contracts.schemas import (
    AshaRef,
    EncounterType,
    Lang,
    ObservationCode,
    ObservationSource,
    ReasonCategory,
    ReferralPacketConsultationSummary,
    ReferralPacketContent,
    ReferralPacketEncounterSummary,
    ReferralPacketPatientSummary,
    RiskLevel,
    Sex,
    TriageConditionMatch,
    TriageResult,
    Urgency,
)
from app.contracts.schemas import (
    Observation as ObservationSchema,
)
from app.core.logging import mask_phone
from app.modules.auth.models import AshaVillage, User
from app.modules.consultations.models import Consultation
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.facilities.models import Village
from app.modules.patients.models import Patient


def build_packet_content(
    db: Session,
    *,
    patient: Patient,
    asha_user: User,
    triage_id: UUID | None,
    urgency: Urgency,
    reason_category: ReasonCategory,
    reason_text: str,
) -> dict[str, Any]:
    """Assemble and serialize a frozen ReferralPacketContent JSON snapshot."""
    triage_row = (
        db.get(TriageAssessment, triage_id)
        if triage_id is not None
        else db.scalar(
            select(TriageAssessment)
            .where(
                TriageAssessment.patient_id == patient.id,
                TriageAssessment.deleted_at.is_(None),
            )
            .order_by(TriageAssessment.created_at.desc())
        )
    )
    triage_summary: TriageResult | None = None
    if triage_row is not None:
        triage_summary = TriageResult(
            rules_version=triage_row.rules_version,
            risk=cast(RiskLevel, triage_row.risk),
            refer=triage_row.refer,
            recommended_urgency=cast(Urgency, triage_row.recommended_urgency),
            red_flags=list(triage_row.red_flags),
            conditions=[TriageConditionMatch.model_validate(c) for c in triage_row.conditions],
            advice_key=triage_row.advice_key,
            advice_text=triage_row.advice_text,
            asha_actions=list(triage_row.asha_actions),
            asha_kit_medicines=list(triage_row.asha_kit_medicines),
            self_care=list(triage_row.self_care),
            call_108=triage_row.call_108,
            disclaimer=triage_row.disclaimer,
            llm_explanation=None,
        )

    v_name = db.scalar(select(Village.name).where(Village.id == patient.village_id))
    patient_summary = ReferralPacketPatientSummary(
        health_id=patient.health_id,
        full_name=patient.full_name,
        age_years=patient.age_years,
        sex=cast(Sex, patient.sex),
        village_name=v_name,
        preferred_language=cast(Lang, patient.preferred_language),
        allergies=list(patient.allergies),
        chronic_conditions=list(patient.chronic_conditions),
        current_medications=[str(m) for m in patient.current_medications],
        is_pregnant=patient.is_pregnant,
        gestation_weeks=patient.gestation_weeks,
    )

    obs_rows = db.scalars(
        select(Observation)
        .where(Observation.patient_id == patient.id, Observation.deleted_at.is_(None))
        .order_by(Observation.observed_at.desc())
        .limit(100)
    ).all()
    trends: dict[str, list[ObservationSchema]] = defaultdict(list)
    latest_vitals: list[ObservationSchema] = []
    for o in obs_rows:
        if len(trends[o.code]) < 5:
            rec_name = db.scalar(select(User.full_name).where(User.id == o.recorded_by_user_id))
            dto = ObservationSchema(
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
            if len(trends[o.code]) == 0:
                latest_vitals.append(dto)
            trends[o.code].append(dto)

    enc_rows = db.scalars(
        select(Encounter)
        .where(Encounter.patient_id == patient.id, Encounter.deleted_at.is_(None))
        .order_by(Encounter.occurred_at.desc())
        .limit(5)
    ).all()
    recent_encounters = [
        ReferralPacketEncounterSummary(
            id=e.id,
            type=cast(EncounterType, e.type),
            occurred_at=e.occurred_at,
            notes=e.notes,
            performed_by_name=db.scalar(
                select(User.full_name).where(User.id == e.performed_by_user_id)
            )
            or "ASHA",
        )
        for e in enc_rows
    ]

    cons_rows = db.scalars(
        select(Consultation)
        .where(Consultation.patient_id == patient.id, Consultation.deleted_at.is_(None))
        .order_by(Consultation.signed_at.desc())
        .limit(5)
    ).all()
    recent_consultations = [
        ReferralPacketConsultationSummary(
            id=c.id,
            diagnosis_text=c.diagnosis_text,
            advice_for_asha=c.advice_for_asha,
            signed_at=c.signed_at,
        )
        for c in cons_rows
    ]

    asha_villages = list(
        db.scalars(
            select(Village.name)
            .join(AshaVillage, AshaVillage.village_id == Village.id)
            .where(AshaVillage.asha_user_id == asha_user.id)
        ).all()
    )
    asha_contact = AshaRef(
        user_id=asha_user.id,
        public_code=asha_user.public_code or "",
        full_name=asha_user.full_name,
        phone_masked=mask_phone(asha_user.phone),
        villages=asha_villages,
    )

    content = ReferralPacketContent(
        reason_category=reason_category,
        reason_text=reason_text,
        urgency=urgency,
        triage_summary=triage_summary,
        patient_summary=patient_summary,
        latest_vitals=latest_vitals,
        vitals_trends=dict(trends),
        recent_encounters=recent_encounters,
        recent_consultations=recent_consultations,
        asha_contact=asha_contact,
    )
    return content.model_dump(mode="json")
