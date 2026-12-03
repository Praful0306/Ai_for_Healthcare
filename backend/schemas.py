from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


RoleType = Literal["asha", "patient", "doctor"]
GenderType = Literal["male", "female", "other"]
LangType = Literal["en", "hi", "kn"]


class RegisterRequest(BaseModel):
    firebase_uid: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    name: str = "User"
    role: RoleType = "asha"
    preferred_language: LangType = "en"
    district: Optional[str] = None
    id_token: Optional[str] = None


class LoginRequest(BaseModel):
    firebase_uid: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    id_token: Optional[str] = None


class AshaLoginRequest(BaseModel):
    asha_id: str = Field(min_length=2, max_length=64)
    name: Optional[str] = None
    district: Optional[str] = None


class DoctorLoginRequest(BaseModel):
    doctor_id: str = Field(min_length=2, max_length=64)
    name: Optional[str] = None


class PatientSendOtpRequest(BaseModel):
    phone: str = Field(min_length=6, max_length=20)


class PatientVerifyOtpRequest(BaseModel):
    phone: str = Field(min_length=6, max_length=20)
    otp: str = Field(min_length=4, max_length=8)
    name: Optional[str] = None


class PatientGoogleLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    name: Optional[str] = None
    id_token: Optional[str] = None


class PreferencesPatch(BaseModel):
    language: LangType


class PatientCreate(BaseModel):
    name: str
    age: int = Field(ge=0, le=150)
    gender: GenderType
    phone: Optional[str] = None
    email: Optional[str] = None
    village: Optional[str] = None
    district: Optional[str] = None
    medical_history: Optional[str] = None
    is_pregnant: bool = False
    weight_kg: Optional[float] = None
    blood_group: Optional[str] = None


class PatientUpdate(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = Field(default=None, ge=0, le=150)
    gender: Optional[GenderType] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    village: Optional[str] = None
    district: Optional[str] = None
    medical_history: Optional[str] = None
    is_pregnant: Optional[bool] = None
    weight_kg: Optional[float] = None
    blood_group: Optional[str] = None
    share_code_active: Optional[bool] = None


class DiagnoseRequest(BaseModel):
    transcription: str
    patient_id: Optional[int] = None
    patient_name: Optional[str] = None
    vitals: Optional[Dict[str, Any]] = None
    additional_context: Optional[str] = None
    language: LangType = "en"
    district: Optional[str] = None


class DiagnoseResponse(BaseModel):
    id: Optional[int] = None
    risk_level: str
    diagnosis: str
    summary: str
    disease_name: str
    confidence_pct: float
    refer_to_hospital: bool
    clinical_summary: str
    recommendations: List[str]
    action_items: List[str]
    medications_suggested: List[str]
    warning_signs: List[str]
    followup_days: int
    sources: List[str]
    community_alert: Optional[str] = None
    llm_tier: str


class TtsRequest(BaseModel):
    text: str
    language: LangType = "en"


class ReferralRequest(BaseModel):
    patient_id: int
    diagnosis: str
    recommendations: List[str] = Field(default_factory=list)
    referring_doctor: str
    referred_to: str
    notes: Optional[str] = None


class AppointmentCreate(BaseModel):
    patient_id: int
    doctor_id: Optional[int] = None
    slot_time: str
    visit_type: str = "consultation"
    booking_channel: Literal["voice", "web"] = "web"
    notes: Optional[str] = None


class AppointmentPatch(BaseModel):
    status: Optional[Literal["pending", "confirmed", "cancelled", "completed"]] = None
    slot_time: Optional[str] = None
    notes: Optional[str] = None


class ChatRequest(BaseModel):
    session_id: str = "default"
    message: str
    role: Optional[RoleType] = None
    language: LangType = "en"


class ShareCodeGenerateRequest(BaseModel):
    patient_id: Optional[int] = None
    doctor_code: Optional[str] = None
    expires_hours: int = Field(default=24, ge=1, le=168)


class ShareCodeValidateRequest(BaseModel):
    code: Optional[str] = None
    share_code: Optional[str] = None


class ShareCodeToggleRequest(BaseModel):
    active: bool


class OfflineActionItem(BaseModel):
    id: Optional[Any] = None
    type: str
    payload: Dict[str, Any] = Field(default_factory=dict)
    createdAt: Optional[str] = None


class SyncBatchRequest(BaseModel):
    actions: List[OfflineActionItem] = Field(default_factory=list)

