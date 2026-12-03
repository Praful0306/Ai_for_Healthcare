"""Patient ORM model with preference columns and pregnancy fields."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin


class Patient(Base, SyncableMixin):
    __tablename__ = "patients"
    __table_args__ = (
        CheckConstraint("sex IN ('M','F','O')", name="sex"),
        CheckConstraint("preferred_language IN ('kn','hi','en')", name="preferred_language"),
        CheckConstraint("voice_gender_pref IN ('female','male','none')", name="voice_gender_pref"),
    )

    health_id: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    owner_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True
    )
    guardian_patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    dob: Mapped[date | None] = mapped_column(Date, nullable=True)
    age_years: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sex: Mapped[str] = mapped_column(String(1), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(8), nullable=True)
    village_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("villages.id"), nullable=False, index=True
    )
    allergies: Mapped[list[str]] = mapped_column(ARRAY(String(120)), nullable=False, default=list)
    chronic_conditions: Mapped[list[str]] = mapped_column(
        ARRAY(String(120)), nullable=False, default=list
    )
    current_medications: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list)
    is_pregnant: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    gestation_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    emergency_contact: Mapped[str | None] = mapped_column(String(120), nullable=True)
    assigned_asha_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True
    )
    registered_by: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )

    # Preference columns stored on patient record
    preferred_language: Mapped[str] = mapped_column(String(4), nullable=False, default="kn")
    has_smartphone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    allow_ai_calls: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    allow_ai_calls_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    call_window_start: Mapped[str] = mapped_column(String(5), nullable=False, default="09:00")
    call_window_end: Mapped[str] = mapped_column(String(5), nullable=False, default="19:00")
    voice_gender_pref: Mapped[str] = mapped_column(String(10), nullable=False, default="female")
    notify_push: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notify_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
