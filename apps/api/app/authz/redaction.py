"""Role-specific DTO shaping and redaction helpers."""

from __future__ import annotations

from typing import Literal, cast

from app.contracts.schemas import (
    Consultation as ConsultationSchema,
)
from app.contracts.schemas import (
    ConsultationAshaView,
    Lang,
    Preferences,
    PrescriptionItem,
    VoiceGenderPref,
)
from app.contracts.schemas import (
    Patient as PatientSchema,
)
from app.contracts.schemas import (
    TriageAssessment as TriageAssessmentSchema,
)
from app.core.logging import mask_phone
from app.modules.consultations.models import Consultation
from app.modules.encounters.models import TriageAssessment
from app.modules.patients.models import Patient


def patient_preferences_dto(patient: Patient) -> Preferences:
    """Build Preferences schema from a Patient ORM row."""
    return Preferences(
        preferred_language=cast(Lang, patient.preferred_language),
        has_smartphone=patient.has_smartphone,
        allow_ai_calls=patient.allow_ai_calls,
        allow_ai_calls_at=patient.allow_ai_calls_at,
        call_window_start=patient.call_window_start,
        call_window_end=patient.call_window_end,
        voice_gender_pref=cast(VoiceGenderPref, patient.voice_gender_pref),
        notify_push=patient.notify_push,
        notify_email=patient.notify_email,
    )


def patient_to_dto(patient: Patient, village_name: str | None = None) -> PatientSchema:
    """Shape a Patient ORM row into the public Patient contract DTO (phone masked)."""
    return PatientSchema(
        id=patient.id,
        health_id=patient.health_id,
        owner_user_id=patient.owner_user_id,
        guardian_patient_id=patient.guardian_patient_id,
        full_name=patient.full_name,
        dob=patient.dob,
        age_years=patient.age_years,
        sex=cast(Literal["M", "F", "O"], patient.sex),
        phone_masked=mask_phone(patient.phone),
        blood_group=patient.blood_group,
        village_id=patient.village_id,
        village_name=village_name,
        allergies=list(patient.allergies),
        chronic_conditions=list(patient.chronic_conditions),
        current_medications=[str(m) for m in patient.current_medications],
        is_pregnant=patient.is_pregnant,
        gestation_weeks=patient.gestation_weeks,
        emergency_contact=patient.emergency_contact,
        assigned_asha_user_id=patient.assigned_asha_user_id,
        preferences=patient_preferences_dto(patient),
        created_at=patient.created_at,
        updated_at=patient.updated_at,
    )


def redact_consultation_for_role(
    consultation: Consultation,
    *,
    doctor_name: str,
    doctor_reg_number: str | None,
    actor_role: str,
) -> ConsultationSchema | ConsultationAshaView:
    """Return full SOAP Consultation for doctors/citizens or ConsultationAshaView for ASHAs."""
    items = [PrescriptionItem.model_validate(item) for item in consultation.prescription]
    if actor_role == "asha":
        return ConsultationAshaView(
            id=consultation.id,
            patient_id=consultation.patient_id,
            doctor_name=doctor_name,
            diagnosis_text=consultation.diagnosis_text,
            advice_for_asha=consultation.advice_for_asha,
            follow_up_date=consultation.follow_up_date,
            prescription=items,
            signed_at=consultation.signed_at,
        )
    return ConsultationSchema(
        id=consultation.id,
        patient_id=consultation.patient_id,
        doctor_user_id=consultation.doctor_user_id,
        doctor_name=doctor_name,
        doctor_reg_number=doctor_reg_number,
        subjective=consultation.subjective,
        objective=consultation.objective,
        assessment=consultation.assessment,
        plan=consultation.plan,
        diagnosis_text=consultation.diagnosis_text,
        advice_for_asha=consultation.advice_for_asha,
        follow_up_date=consultation.follow_up_date,
        prescription=items,
        signed_at=consultation.signed_at,
        created_at=consultation.created_at,
    )


def redact_triage_for_role(
    triage: TriageAssessment,
    *,
    patient_name: str | None = None,
    patient_health_id: str | None = None,
    reviewed_by_name: str | None = None,
    actor_role: str = "asha",
) -> TriageAssessmentSchema:
    """Shape TriageAssessment DTO, hiding internal reviewer notes from citizens."""
    return TriageAssessmentSchema(
        id=triage.id,
        patient_id=triage.patient_id,
        patient_name=patient_name,
        patient_health_id=patient_health_id,
        encounter_id=triage.encounter_id,
        rules_version=triage.rules_version,
        risk=cast(Literal["LOW", "MEDIUM", "HIGH", "EMERGENCY"], triage.risk),
        red_flags=list(triage.red_flags),
        conditions=[],
        advice_text=triage.advice_text,
        refer=triage.refer,
        review_status=cast(
            Literal["NOT_REQUIRED", "PENDING", "AGREED", "MODIFIED", "ESCALATED"],
            triage.review_status,
        ),
        reviewer_notes=None if actor_role == "citizen" else triage.reviewer_notes,
        reviewed_by_name=None if actor_role == "citizen" else reviewed_by_name,
        reviewed_at=triage.reviewed_at,
        created_at=triage.created_at,
    )
