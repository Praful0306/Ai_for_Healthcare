from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    firebase_uid = Column(String(128), unique=True, nullable=False, index=True)
    email = Column(String(255), nullable=True, index=True)
    name = Column(String(255), nullable=False, default="User")
    role = Column(String(32), nullable=False, default="asha")  # asha / patient / doctor
    preferred_language = Column(String(8), nullable=False, default="en")
    district = Column(String(128), nullable=True)
    password_hash = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, index=True)
    age = Column(Integer, nullable=False)
    gender = Column(String(16), nullable=False)  # male / female / other
    phone = Column(String(32), nullable=True, index=True)
    email = Column(String(255), nullable=True)
    village = Column(String(128), nullable=True, index=True)
    district = Column(String(128), nullable=True, index=True)
    medical_history = Column(Text, nullable=True)
    is_pregnant = Column(Boolean, default=False, nullable=False)
    weight_kg = Column(Float, nullable=True)
    blood_group = Column(String(16), nullable=True)
    share_code = Column(String(16), unique=True, nullable=False, index=True)
    share_code_active = Column(Boolean, default=True, nullable=False)
    firebase_uid = Column(String(128), nullable=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    asha_worker_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    reports = relationship("MedicalReport", back_populates="patient", cascade="all, delete-orphan")
    diagnoses = relationship("DiagnosisLog", back_populates="patient")


class MedicalReport(Base):
    __tablename__ = "medical_reports"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    report_title = Column(String(255), nullable=True)
    report_type = Column(String(64), nullable=True)
    bp = Column(String(32), nullable=True)
    hr = Column(Float, nullable=True)
    temp = Column(Float, nullable=True)
    spo2 = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    sugar_fasting = Column(Float, nullable=True)
    sugar_post = Column(Float, nullable=True)
    cholesterol = Column(Float, nullable=True)
    hemoglobin = Column(Float, nullable=True)
    creatinine = Column(Float, nullable=True)
    symptoms = Column(Text, nullable=True)
    diagnosis = Column(Text, nullable=True)
    medications = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    risk_level = Column(String(32), nullable=True)
    ai_risk_level = Column(String(32), nullable=True)
    ai_summary = Column(Text, nullable=True)
    ai_confidence = Column(Float, nullable=True)
    is_ai_extracted = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="reports")


class DiagnosisLog(Base):
    __tablename__ = "diagnosis_logs"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=True, index=True)
    asha_worker_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    district = Column(String(128), nullable=True, index=True)
    language = Column(String(8), nullable=False, default="en")
    symptoms = Column(Text, nullable=False)
    disease_name = Column(String(128), nullable=True, index=True)
    diagnosis = Column(Text, nullable=False)
    risk_level = Column(String(32), nullable=False)
    confidence_pct = Column(Float, nullable=True)
    refer_to_hospital = Column(Boolean, default=False, nullable=False)
    action_items = Column(JSON, default=list, nullable=False)
    recommendations = Column(JSON, default=list, nullable=False)
    medications_suggested = Column(JSON, default=list, nullable=False)
    warning_signs = Column(JSON, default=list, nullable=False)
    followup_days = Column(Integer, default=3, nullable=False)
    sources = Column(JSON, default=list, nullable=False)
    community_alert = Column(Text, nullable=True)
    followup_closed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="diagnoses")


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    slot_time = Column(String(64), nullable=False)
    visit_type = Column(String(64), nullable=False, default="consultation")
    status = Column(String(32), nullable=False, default="pending")  # pending/confirmed/cancelled/completed
    booking_channel = Column(String(16), nullable=False, default="web")  # voice/web
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ShareCodeAccess(Base):
    __tablename__ = "share_code_accesses"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    code = Column(String(16), nullable=False, index=True)
    active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)


class ReferralLog(Base):
    __tablename__ = "referral_logs"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    diagnosis = Column(Text, nullable=False)
    recommendations = Column(JSON, default=list, nullable=False)
    referring_doctor = Column(String(255), nullable=False)
    referred_to = Column(String(255), nullable=False)
    notes = Column(Text, nullable=True)
    pdf_path = Column(String(512), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    role = Column(String(32), nullable=True)
    type = Column(String(64), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    role = Column(String(32), nullable=False, default="patient")
    sender = Column(String(16), nullable=False)  # user / assistant
    message = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

