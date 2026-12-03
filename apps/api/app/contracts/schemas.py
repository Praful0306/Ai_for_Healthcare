"""FROZEN CONTRACT — Sahayak AI Pydantic v2 schemas matching packages/contracts/src/types.ts."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Generic, Literal, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")

Role = Literal["citizen", "asha", "doctor", "admin"]
ActorRole = Literal["citizen", "asha", "doctor", "admin", "system", "voice"]
Lang = Literal["kn", "hi", "en"]
UserStatus = Literal["INVITED", "ACTIVE", "LOCKED", "DEACTIVATED"]
DoctorVerificationStatus = Literal["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]
PracticeType = Literal["GOVT", "PRIVATE"]
FacilityType = Literal["SC", "PHC", "CHC", "DH", "MC", "PRIVATE_CLINIC", "PRIVATE_HOSPITAL"]
VoiceGenderPref = Literal["female", "male", "none"]
Sex = Literal["M", "F", "O"]
RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "EMERGENCY"]
Urgency = Literal["EMERGENCY", "URGENT", "ROUTINE"]
ReferralStatus = Literal["CREATED", "ACKNOWLEDGED", "BOOKED", "SEEN", "CLOSED", "CANCELLED"]
ReasonCategory = Literal[
    "SUSPECTED_PREECLAMPSIA",
    "HIGH_FEVER",
    "NEWBORN_DANGER",
    "LAB_ABNORMALITY",
    "RESPIRATORY_DISTRESS",
    "SEVERE_ANAEMIA",
    "OTHER",
]
ReviewStatus = Literal["NOT_REQUIRED", "PENDING", "AGREED", "MODIFIED", "ESCALATED"]
EncounterType = Literal[
    "ASHA_HOME_VISIT",
    "SELF_REPORT",
    "OPD",
    "TELECONSULT",
    "ANC",
    "IMMUNIZATION",
]
ObservationSource = Literal["MANUAL", "OCR", "DEVICE"]
AccessGrantVia = Literal["CODE", "REFERRAL_CODE", "APPOINTMENT", "BREAK_GLASS", "EXTENSION"]
AccessCodePurpose = Literal["GENERAL", "REFERRAL"]
AppointmentStatus = Literal[
    "BOOKED",
    "CONFIRMED",
    "CHECKED_IN",
    "COMPLETED",
    "CANCELLED",
    "NO_SHOW",
]
AppointmentMode = Literal["IN_PERSON", "TELECONSULT"]
BookedByKind = Literal["CITIZEN", "ASHA", "DOCTOR", "AUTOMATION", "VOICE_AGENT"]
ConfirmationStatus = Literal["PENDING", "CONFIRMED_BY_PATIENT", "NO_RESPONSE"]
TaskType = Literal[
    "ANC_DUE",
    "VACCINE_DUE",
    "FOLLOW_UP",
    "REFERRAL_CHECK",
    "HIGH_RISK_VISIT",
    "REMIND_PATIENT",
    "CUSTOM",
]
TaskStatus = Literal["PENDING", "DONE", "CANCELLED"]
TaskSource = Literal["AUTO", "DOCTOR", "MANUAL", "AUTOMATION"]
MessageJobStatus = Literal[
    "PLANNED",
    "IN_PROGRESS",
    "DELIVERED",
    "ACKED",
    "FAILED",
    "CANCELLED",
    "EXPIRED",
]
VoiceMode = Literal["simulate", "live"]
VoiceCallStatus = Literal[
    "QUEUED",
    "DISPATCHED",
    "IN_PROGRESS",
    "COMPLETED",
    "NO_ANSWER",
    "BUSY",
    "FAILED",
    "VOICEMAIL",
    "CANCELED",
    "FAILED_NO_WEBHOOK",
    "SIMULATED",
]

ErrorCode = Literal[
    "VALIDATION_ERROR",
    "AUTH_INVALID_CREDENTIALS",
    "AUTH_TOKEN_EXPIRED",
    "AUTH_PASSWORD_CHANGE_REQUIRED",
    "AUTH_TOTP_REQUIRED",
    "AUTH_ACCOUNT_LOCKED",
    "AUTH_ACCOUNT_DEACTIVATED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "USERNAME_TAKEN",
    "SLOT_TAKEN",
    "DOCTOR_NOT_VERIFIED",
    "ACCESS_CODE_INVALID",
    "ACCESS_CODE_RATE_LIMITED",
    "GRANT_EXPIRED",
    "RATE_LIMITED",
    "FILE_TOO_LARGE",
    "UNSUPPORTED_FILE_TYPE",
    "BUDGET_EXHAUSTED",
    "PROVIDER_UNAVAILABLE",
    "CONFIRMATION_REQUIRED",
    "INTERNAL_ERROR",
]

ObservationCode = Literal[
    "bp_systolic",
    "bp_diastolic",
    "heart_rate",
    "temperature_c",
    "spo2",
    "resp_rate",
    "weight_kg",
    "height_cm",
    "muac_cm",
    "blood_glucose_random",
    "blood_glucose_fasting",
    "hemoglobin",
    "fetal_heart_rate",
    "fundal_height_cm",
    "urine_albumin",
    "urine_sugar",
    "platelets",
    "wbc",
    "creatinine",
]

OBSERVATION_UNITS: dict[str, str] = {
    "bp_systolic": "mmHg",
    "bp_diastolic": "mmHg",
    "heart_rate": "bpm",
    "temperature_c": "°C",
    "spo2": "%",
    "resp_rate": "/min",
    "weight_kg": "kg",
    "height_cm": "cm",
    "muac_cm": "cm",
    "blood_glucose_random": "mg/dL",
    "blood_glucose_fasting": "mg/dL",
    "hemoglobin": "g/dL",
    "fetal_heart_rate": "bpm",
    "fundal_height_cm": "cm",
    "urine_albumin": "+",
    "urine_sugar": "+",
    "platelets": "/µL",
    "wbc": "/µL",
    "creatinine": "mg/dL",
}

SymptomCode = Literal[
    "fever",
    "high_fever",
    "chills_rigors",
    "headache",
    "severe_headache",
    "blurred_vision",
    "swelling_face_hands",
    "vaginal_bleeding",
    "convulsions",
    "reduced_fetal_movement",
    "leaking_fluid",
    "cough",
    "cough_2_weeks",
    "night_sweats",
    "weight_loss",
    "hemoptysis",
    "shortness_of_breath",
    "chest_pain",
    "chest_indrawing",
    "retro_orbital_pain",
    "joint_pain",
    "rash",
    "bleeding_gums_nose",
    "watery_diarrhea",
    "rice_water_stool",
    "blood_in_stool",
    "vomiting",
    "persistent_vomiting",
    "abdominal_pain",
    "severe_abdominal_pain",
    "sunken_eyes",
    "pallor",
    "fatigue",
    "jaundice",
    "dark_urine",
    "altered_sensorium",
    "snakebite",
    "polyuria",
    "polydipsia",
    "tingling_feet",
    "loss_of_taste_smell",
    "sore_throat",
    "dizziness",
]

EventType = Literal[
    "REFERRAL_CREATED",
    "REFERRAL_RESPONDED",
    "CONSULTATION_SIGNED",
    "ACCESS_GRANT_CREATED",
    "PATIENT_REGISTERED",
    "APPOINTMENT_BOOKED",
    "APPOINTMENT_RESCHEDULED",
    "APPOINTMENT_CANCELLED",
]


class ContractModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class ApiErrorBody(ContractModel):
    code: ErrorCode
    message: str
    details: dict[str, Any] | None = None
    request_id: str


class ApiError(ContractModel):
    error: ApiErrorBody


class Ok(ContractModel):
    ok: bool = True


class Page(ContractModel, Generic[T]):
    items: list[T]
    next_cursor: str | None = None


class MetaFeatures(ContractModel):
    google_login: bool = False
    turnstile: bool = False
    voice_mode: VoiceMode = "simulate"
    ai_mode: VoiceMode = "simulate"
    push_enabled: bool = False


class Meta(ContractModel):
    app: str = "Sahayak AI"
    version: str = "2.0.0"
    rules_version: str
    languages: list[Lang] = Field(default_factory=lambda: ["kn", "hi", "en"])
    features: MetaFeatures


class Preferences(ContractModel):
    preferred_language: Lang = "en"
    has_smartphone: bool = True
    allow_ai_calls: bool = False
    allow_ai_calls_at: datetime | None = None
    call_window_start: str = "09:00"
    call_window_end: str = "19:00"
    voice_gender_pref: VoiceGenderPref = "female"
    notify_push: bool = True
    notify_email: bool = False


class PreferencesUpdate(ContractModel):
    preferred_language: Lang | None = None
    has_smartphone: bool | None = None
    allow_ai_calls: bool | None = None
    call_window_start: str | None = None
    call_window_end: str | None = None
    voice_gender_pref: VoiceGenderPref | None = None
    notify_push: bool | None = None
    notify_email: bool | None = None


class RegisterRequest(ContractModel):
    intent: Literal["citizen", "doctor"]
    email: str | None = None
    username: str | None = None
    phone: str | None = None
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)
    preferred_language: Lang = "en"
    turnstile_token: str | None = None


class LoginRequest(ContractModel):
    identifier: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=128)
    turnstile_token: str | None = None


class ChangePasswordRequest(ContractModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class Village(ContractModel):
    id: UUID
    code: str
    name: str
    block: str | None = None
    district: str
    state: str


class Facility(ContractModel):
    id: UUID
    code: str
    name: str
    type: FacilityType
    ownership: PracticeType
    district: str
    block: str | None = None
    address: str | None = None
    phone: str | None = None


class Me(ContractModel):
    id: UUID
    role: Role
    status: UserStatus
    username: str | None = None
    public_code: str | None = None
    email: str | None = None
    phone_masked: str | None = None
    full_name: str
    must_change_password: bool = False
    onboarding_complete: bool = False
    doctor_verification_status: DoctorVerificationStatus | None = None
    preferences: Preferences
    self_patient_id: UUID | None = None
    assigned_villages: list[Village] = Field(default_factory=list)


class AuthResponse(ContractModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    me: Me


class UsernameAvailability(ContractModel):
    username: str
    available: bool
    reason: str | None = None


class CitizenOnboardingRequest(ContractModel):
    preferred_language: Lang
    username: str = Field(min_length=3, max_length=20)
    full_name: str = Field(min_length=1, max_length=120)
    dob: date | None = None
    age_years: int | None = Field(default=None, ge=0, le=120)
    sex: Sex
    phone: str = Field(min_length=10, max_length=16)
    village_id: UUID
    has_smartphone: bool
    allow_ai_calls: bool
    voice_gender_pref: VoiceGenderPref = "female"
    call_window_start: str = "09:00"
    call_window_end: str = "19:00"


class DoctorApplicationRequest(ContractModel):
    registration_number: str = Field(min_length=2, max_length=64)
    council: str = Field(min_length=2, max_length=120)
    qualification: str = Field(min_length=2, max_length=120)
    specialization: str = Field(min_length=2, max_length=120)
    years_experience: int = Field(ge=0, le=80)
    languages: list[Lang] = Field(min_length=1)
    practice_type: PracticeType
    facility_id: UUID
    document_file_ids: list[UUID] = Field(default_factory=list)


class DoctorApplication(ContractModel):
    user_id: UUID
    public_code: str | None = None
    full_name: str
    email: str | None = None
    phone_masked: str | None = None
    registration_number: str
    council: str
    qualification: str
    specialization: str
    years_experience: int
    languages: list[Lang]
    practice_type: PracticeType
    facility_id: UUID
    facility_name: str | None = None
    verification_status: DoctorVerificationStatus
    verified_at: datetime | None = None
    decision_reason: str | None = None
    created_at: datetime


class DecisionRequest(ContractModel):
    reason: str = Field(min_length=2, max_length=500)


class DoctorPublic(ContractModel):
    user_id: UUID
    public_code: str
    full_name: str
    qualification: str
    specialization: str
    years_experience: int
    languages: list[Lang]
    practice_type: PracticeType
    facility_id: UUID
    facility_name: str
    district: str
    verified: bool = True


class AshaSummary(ContractModel):
    user_id: UUID
    public_code: str
    full_name: str
    status: UserStatus
    phone_masked: str | None = None
    phc_facility_id: UUID | None = None
    phc_facility_name: str | None = None
    supervisor_name: str | None = None
    villages: list[Village] = Field(default_factory=list)
    created_at: datetime


class AdminCreateAshaRequest(ContractModel):
    full_name: str = Field(min_length=1, max_length=120)
    phone: str | None = None
    phc_facility_id: UUID
    village_ids: list[UUID] = Field(min_length=1)
    supervisor_name: str | None = None
    preferred_language: Lang = "kn"


class CredentialSlip(ContractModel):
    slip_id: UUID
    user_id: UUID
    public_code: str
    full_name: str
    temporary_password: str
    villages: list[str]
    pdf_url: str
    expires_at: datetime


class AdminOverview(ContractModel):
    total_patients: int
    total_ashas: int
    approved_doctors: int
    pending_doctors: int
    active_grants: int
    open_referrals: int
    appointments_today: int
    voice_minutes_used: float
    voice_minutes_cap: float


class AuditEntry(ContractModel):
    id: UUID
    actor_user_id: UUID | None = None
    actor_name: str | None = None
    actor_role: ActorRole
    action: str
    entity_type: str
    entity_id: str | None = None
    patient_id: UUID | None = None
    request_id: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class Patient(ContractModel):
    id: UUID
    health_id: str
    owner_user_id: UUID | None = None
    guardian_patient_id: UUID | None = None
    full_name: str
    dob: date | None = None
    age_years: int | None = None
    sex: Sex
    phone_masked: str | None = None
    blood_group: str | None = None
    village_id: UUID
    village_name: str | None = None
    allergies: list[str] = Field(default_factory=list)
    chronic_conditions: list[str] = Field(default_factory=list)
    current_medications: list[str] = Field(default_factory=list)
    is_pregnant: bool = False
    gestation_weeks: int | None = None
    emergency_contact: str | None = None
    assigned_asha_user_id: UUID | None = None
    preferences: Preferences
    created_at: datetime
    updated_at: datetime


class CreatePatientRequest(ContractModel):
    full_name: str = Field(min_length=1, max_length=120)
    dob: date | None = None
    age_years: int | None = Field(default=None, ge=0, le=120)
    sex: Sex
    phone: str | None = None
    blood_group: str | None = None
    village_id: UUID
    allergies: list[str] = Field(default_factory=list)
    chronic_conditions: list[str] = Field(default_factory=list)
    current_medications: list[str] = Field(default_factory=list)
    is_pregnant: bool = False
    gestation_weeks: int | None = Field(default=None, ge=1, le=45)
    emergency_contact: str | None = None
    preferred_language: Lang = "kn"
    has_smartphone: bool = False
    allow_ai_calls: bool = False


class UpdatePatientRequest(ContractModel):
    full_name: str | None = None
    dob: date | None = None
    age_years: int | None = Field(default=None, ge=0, le=120)
    phone: str | None = None
    blood_group: str | None = None
    allergies: list[str] | None = None
    chronic_conditions: list[str] | None = None
    current_medications: list[str] | None = None
    is_pregnant: bool | None = None
    gestation_weeks: int | None = Field(default=None, ge=1, le=45)
    emergency_contact: str | None = None


class ObservationInput(ContractModel):
    code: ObservationCode
    value_num: float | None = None
    value_text: str | None = None
    unit: str | None = None
    observed_at: datetime | None = None
    source: ObservationSource = "MANUAL"


class Observation(ContractModel):
    id: UUID
    patient_id: UUID
    encounter_id: UUID | None = None
    code: ObservationCode
    value_num: float | None = None
    value_text: str | None = None
    unit: str
    observed_at: datetime
    source: ObservationSource
    recorded_by_name: str | None = None


class TriageInput(ContractModel):
    patient_id: UUID | None = None
    age_years: int | None = Field(default=None, ge=0, le=120)
    sex: Sex | None = None
    is_pregnant: bool = False
    gestation_weeks: int | None = Field(default=None, ge=1, le=45)
    symptoms: list[SymptomCode] = Field(default_factory=list)
    symptom_duration_days: int | None = Field(default=None, ge=0, le=365)
    vitals: dict[ObservationCode, float] = Field(default_factory=dict)
    notes: str | None = None
    language: Lang = "en"


class TriageConditionMatch(ContractModel):
    condition_id: str
    name: str
    score: float
    matched_symptoms: list[str] = Field(default_factory=list)
    matched_vitals: list[str] = Field(default_factory=list)


class TriageLlmExplanation(ContractModel):
    explanation: str
    questions_to_ask: list[str] = Field(default_factory=list)
    counselling_points: list[str] = Field(default_factory=list)
    model: str


class TriageResult(ContractModel):
    rules_version: str
    risk: RiskLevel
    refer: bool
    recommended_urgency: Urgency
    red_flags: list[str] = Field(default_factory=list)
    conditions: list[TriageConditionMatch] = Field(default_factory=list)
    advice_key: str
    advice_text: str
    asha_actions: list[str] = Field(default_factory=list)
    asha_kit_medicines: list[str] = Field(default_factory=list)
    self_care: list[str] = Field(default_factory=list)
    call_108: bool = False
    disclaimer: str
    llm_explanation: TriageLlmExplanation | None = None


class TriageAssessment(ContractModel):
    id: UUID
    patient_id: UUID
    patient_name: str | None = None
    patient_health_id: str | None = None
    encounter_id: UUID | None = None
    rules_version: str
    risk: RiskLevel
    red_flags: list[str] = Field(default_factory=list)
    conditions: list[TriageConditionMatch] = Field(default_factory=list)
    advice_text: str
    refer: bool
    review_status: ReviewStatus
    reviewer_notes: str | None = None
    reviewed_by_name: str | None = None
    reviewed_at: datetime | None = None
    created_at: datetime


class ReviewRequest(ContractModel):
    decision: Literal["AGREED", "MODIFIED", "ESCALATED"]
    notes: str | None = None
    override_risk: RiskLevel | None = None
    follow_up_in_days: int | None = Field(default=None, ge=1, le=180)


class CreateEncounterRequest(ContractModel):
    patient_id: UUID
    type: EncounterType
    facility_id: UUID | None = None
    occurred_at: datetime | None = None
    notes: str | None = None
    observations: list[ObservationInput] = Field(default_factory=list)
    symptoms: list[SymptomCode] = Field(default_factory=list)
    symptom_duration_days: int | None = Field(default=None, ge=0, le=365)


class Encounter(ContractModel):
    id: UUID
    patient_id: UUID
    type: EncounterType
    performed_by_user_id: UUID
    performed_by_name: str
    performed_by_role: Role
    facility_id: UUID | None = None
    occurred_at: datetime
    notes: str | None = None
    observations: list[Observation] = Field(default_factory=list)
    triage: TriageResult | None = None
    triage_id: UUID | None = None
    created_at: datetime


class AshaRef(ContractModel):
    user_id: UUID
    public_code: str
    full_name: str
    phone_masked: str | None = None
    villages: list[str] = Field(default_factory=list)


class AccessCodeCreateRequest(ContractModel):
    patient_id: UUID
    restricted_doctor_id: UUID | None = None
    restricted_facility_id: UUID | None = None


class AccessCodeCreated(ContractModel):
    id: UUID
    patient_id: UUID
    code: str
    qr_payload: str
    redeem_by: datetime
    purpose: AccessCodePurpose


class AccessCodeInfo(ContractModel):
    id: UUID
    patient_id: UUID
    purpose: AccessCodePurpose
    restricted_doctor_id: UUID | None = None
    restricted_facility_id: UUID | None = None
    redeem_by: datetime
    redeemed_at: datetime | None = None
    revoked_at: datetime | None = None
    created_at: datetime


class RedeemRequest(ContractModel):
    code: str = Field(min_length=4, max_length=16)


class AccessGrant(ContractModel):
    id: UUID
    patient_id: UUID
    patient_name: str | None = None
    patient_health_id: str | None = None
    doctor_user_id: UUID
    doctor_name: str | None = None
    facility_name: str | None = None
    via: AccessGrantVia
    starts_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None
    reason: str | None = None


class AccessLogEntry(ContractModel):
    id: UUID
    actor_name: str
    actor_role: ActorRole
    action: str
    via: str | None = None
    occurred_at: datetime


class BreakGlassRequest(ContractModel):
    health_id: str = Field(min_length=4, max_length=32)
    reason: str = Field(min_length=5, max_length=500)


class CreateReferralRequest(ContractModel):
    patient_id: UUID
    triage_id: UUID | None = None
    to_facility_id: UUID
    to_doctor_id: UUID | None = None
    urgency: Urgency
    reason_category: ReasonCategory
    reason_text: str = Field(min_length=2, max_length=1000)
    consent_confirmed: bool


class Referral(ContractModel):
    id: UUID
    patient_id: UUID
    patient_name: str
    patient_health_id: str
    triage_id: UUID | None = None
    from_user_id: UUID
    from_asha_name: str
    to_facility_id: UUID
    to_facility_name: str
    to_doctor_id: UUID | None = None
    to_doctor_name: str | None = None
    urgency: Urgency
    reason_category: ReasonCategory
    reason_text: str
    status: ReferralStatus
    appointment_id: UUID | None = None
    appointment_slot_start: datetime | None = None
    doctor_response: str | None = None
    advice_for_asha: str | None = None
    created_at: datetime
    acknowledged_at: datetime | None = None
    responded_at: datetime | None = None
    closed_at: datetime | None = None


class ReferralPacketPatientSummary(ContractModel):
    health_id: str
    full_name: str
    age_years: int | None = None
    sex: Sex
    village_name: str | None = None
    preferred_language: Lang
    allergies: list[str] = Field(default_factory=list)
    chronic_conditions: list[str] = Field(default_factory=list)
    current_medications: list[str] = Field(default_factory=list)
    is_pregnant: bool = False
    gestation_weeks: int | None = None


class ReferralPacketEncounterSummary(ContractModel):
    id: UUID
    type: EncounterType
    occurred_at: datetime
    notes: str | None = None
    performed_by_name: str


class ReferralPacketConsultationSummary(ContractModel):
    id: UUID
    diagnosis_text: str
    advice_for_asha: str | None = None
    signed_at: datetime | None = None


class ReferralPacketContent(ContractModel):
    reason_category: ReasonCategory
    reason_text: str
    urgency: Urgency
    triage_summary: TriageResult | None = None
    patient_summary: ReferralPacketPatientSummary
    latest_vitals: list[Observation] = Field(default_factory=list)
    vitals_trends: dict[str, list[Observation]] = Field(default_factory=dict)
    recent_encounters: list[ReferralPacketEncounterSummary] = Field(default_factory=list)
    recent_consultations: list[ReferralPacketConsultationSummary] = Field(default_factory=list)
    asha_contact: AshaRef


class ReferralPacket(ContractModel):
    referral_id: UUID
    content: ReferralPacketContent
    pdf_url: str | None = None
    created_at: datetime


class RespondReferralRequest(ContractModel):
    doctor_response: str = Field(min_length=2, max_length=2000)
    advice_for_asha: str | None = None
    follow_up_in_days: int | None = Field(default=None, ge=1, le=180)


class PrescriptionItem(ContractModel):
    drug_name: str = Field(min_length=1, max_length=120)
    dosage: str = Field(min_length=1, max_length=64)
    frequency: str = Field(min_length=1, max_length=64)
    duration_days: int = Field(ge=1, le=365)
    instructions: str | None = None


class CreateConsultationRequest(ContractModel):
    patient_id: UUID
    referral_id: UUID | None = None
    appointment_id: UUID | None = None
    subjective: str = Field(min_length=1, max_length=4000)
    objective: str = Field(min_length=1, max_length=4000)
    assessment: str = Field(min_length=1, max_length=4000)
    plan: str = Field(min_length=1, max_length=4000)
    diagnosis_text: str = Field(min_length=1, max_length=500)
    advice_for_asha: str | None = None
    follow_up_date: date | None = None
    book_follow_up: bool = False
    prescription: list[PrescriptionItem] = Field(default_factory=list)


class Consultation(ContractModel):
    id: UUID
    patient_id: UUID
    doctor_user_id: UUID
    doctor_name: str
    doctor_reg_number: str | None = None
    subjective: str
    objective: str
    assessment: str
    plan: str
    diagnosis_text: str
    advice_for_asha: str | None = None
    follow_up_date: date | None = None
    prescription: list[PrescriptionItem] = Field(default_factory=list)
    signed_at: datetime
    created_at: datetime


class ConsultationAshaView(ContractModel):
    id: UUID
    patient_id: UUID
    doctor_name: str
    diagnosis_text: str
    advice_for_asha: str | None = None
    follow_up_date: date | None = None
    prescription: list[PrescriptionItem] = Field(default_factory=list)
    signed_at: datetime


class Task(ContractModel):
    id: UUID
    assignee_user_id: UUID
    patient_id: UUID | None = None
    patient_name: str | None = None
    type: TaskType
    title: str
    due_date: date
    priority: int
    status: TaskStatus
    source: TaskSource
    created_at: datetime


class TaskUpdate(ContractModel):
    status: TaskStatus


class CreateTaskRequest(ContractModel):
    patient_id: UUID
    type: TaskType
    title: str = Field(min_length=2, max_length=300)
    due_date: date
    priority: int = Field(default=2, ge=1, le=4)


class Notification(ContractModel):
    id: UUID
    title: str
    body: str
    link: str | None = None
    read_at: datetime | None = None
    created_at: datetime


class Slot(ContractModel):
    doctor_user_id: UUID
    facility_id: UUID
    slot_start: datetime
    slot_end: datetime
    available: bool = True


class BookAppointmentRequest(ContractModel):
    patient_id: UUID
    doctor_user_id: UUID
    slot_start: datetime
    mode: AppointmentMode = "IN_PERSON"
    reason: str | None = None
    referral_id: UUID | None = None


class Appointment(ContractModel):
    id: UUID
    patient_id: UUID
    patient_name: str
    doctor_user_id: UUID
    doctor_name: str
    facility_id: UUID
    facility_name: str
    slot_start: datetime
    slot_end: datetime
    mode: AppointmentMode
    status: AppointmentStatus
    reason: str | None = None
    booked_by_kind: BookedByKind
    referral_id: UUID | None = None
    confirmation_status: ConfirmationStatus
    created_at: datetime


class CancelRequest(ContractModel):
    reason: str | None = None


class RescheduleRequest(ContractModel):
    new_slot_start: datetime
    reason: str | None = None


class AppointmentStatusUpdate(ContractModel):
    status: Literal["CHECKED_IN", "COMPLETED", "NO_SHOW"]


class AvailabilityRule(ContractModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: str
    end_time: str
    slot_minutes: int = Field(default=15, ge=5, le=120)
    mode: AppointmentMode = "IN_PERSON"
    active: bool = True


class PutAvailabilityRequest(ContractModel):
    rules: list[AvailabilityRule]


class RequestCallRequest(ContractModel):
    patient_id: UUID
    purpose: str | None = None


class PatientSummary(ContractModel):
    patient: Patient
    latest_vitals: list[Observation] = Field(default_factory=list)
    recent_encounters: list[Encounter] = Field(default_factory=list)
    recent_consultations: list[Consultation | ConsultationAshaView] = Field(default_factory=list)
    referrals: list[Referral] = Field(default_factory=list)
    upcoming_appointments: list[Appointment] = Field(default_factory=list)
    assigned_asha: AshaRef | None = None
    active_grant: AccessGrant | None = None


class AshaToday(ContractModel):
    tasks: list[Task] = Field(default_factory=list)
    high_risk_patients: list[Patient] = Field(default_factory=list)
    recent_referrals: list[Referral] = Field(default_factory=list)
    unread_notifications: int = 0


class DoctorDashboard(ContractModel):
    todays_appointments: list[Appointment] = Field(default_factory=list)
    open_referrals: list[Referral] = Field(default_factory=list)
    pending_reviews_count: int = 0
    active_grants: list[AccessGrant] = Field(default_factory=list)


class VoiceBudget(ContractModel):
    total_minutes_cap: float
    daily_minutes_cap: float
    minutes_used_total: float
    minutes_used_today: float
    minutes_reserved: float
    remaining_minutes: float
    estimated_cost_inr: float
    kill_switch: bool
    voice_mode: VoiceMode


class VoiceBudgetUpdate(ContractModel):
    total_minutes_cap: float | None = Field(default=None, ge=0.0)
    daily_minutes_cap: float | None = Field(default=None, ge=0.0)
    kill_switch: bool | None = None


class VoiceCall(ContractModel):
    id: UUID
    patient_id: UUID | None = None
    call_type: str
    to_number_masked: str
    language: Lang
    status: VoiceCallStatus
    duration_sec: int | None = None
    billed_minutes: float = 0.0
    outcome: str | None = None
    summary: str | None = None
    needs_review: bool = False
    dispatched_at: datetime | None = None
    ended_at: datetime | None = None
    created_at: datetime


class TestCallRequest(ContractModel):
    to_number: str = Field(min_length=10, max_length=16)
    language: Lang = "kn"
    call_type: str = "APPT_REMINDER"
    scenario: Literal[
        "CONFIRM",
        "RESCHEDULE",
        "NO_ANSWER",
        "DANGER_SIGN",
        "WRONG_PERSON",
        "NO_WEBHOOK",
    ] = "CONFIRM"


class MessageJob(ContractModel):
    id: UUID
    kind: str
    recipient_user_id: UUID | None = None
    recipient_patient_id: UUID | None = None
    priority: int
    status: MessageJobStatus
    attempts: int
    last_error: str | None = None
    not_before: datetime
    created_at: datetime


class AssistantTextTurn(ContractModel):
    patient_id: UUID | None = None
    text: str = Field(min_length=1, max_length=2000)
    language: Lang | None = None


class AssistantProposedAction(ContractModel):
    action_id: UUID
    kind: Literal["BOOK_APPOINTMENT", "RESCHEDULE_APPOINTMENT", "CANCEL_APPOINTMENT", "NONE"]
    summary: str
    payload: dict[str, Any] = Field(default_factory=dict)


class AssistantTurnResponse(ContractModel):
    session_id: UUID
    transcript: str
    reply_text: str
    reply_audio_url: str | None = None
    intent: str
    emergency: bool = False
    requires_confirmation: bool = False
    proposed_action: AssistantProposedAction | None = None
    triage: TriageResult | None = None
    degraded_reason: str | None = None


class AssistantConfirmResponse(ContractModel):
    ok: bool = True
    message: str
    appointment: Appointment | None = None


class PushSubscribeRequest(ContractModel):
    endpoint: str
    p256dh: str
    auth: str
