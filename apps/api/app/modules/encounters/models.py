"""Encounters, observations, and triage assessments ORM models."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin


class Encounter(Base, SyncableMixin):
    __tablename__ = "encounters"
    __table_args__ = (
        CheckConstraint(
            "type IN ('ASHA_HOME_VISIT','SELF_REPORT','OPD','TELECONSULT','ANC','IMMUNIZATION')",
            name="type",
        ),
    )

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    type: Mapped[str] = mapped_column(String(24), nullable=False)
    performed_by_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    facility_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("facilities.id"), nullable=True
    )
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    symptoms: Mapped[list[str]] = mapped_column(ARRAY(String(64)), nullable=False, default=list)
    symptom_duration_days: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Observation(Base, SyncableMixin):
    __tablename__ = "observations"
    __table_args__ = (CheckConstraint("source IN ('MANUAL','OCR','DEVICE')", name="source"),)

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    encounter_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("encounters.id"), nullable=True, index=True
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    value_num: Mapped[float | None] = mapped_column(Float, nullable=True)
    value_text: Mapped[str | None] = mapped_column(String(120), nullable=True)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="MANUAL")
    recorded_by_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )


class TriageAssessment(Base, SyncableMixin):
    __tablename__ = "triage_assessments"
    __table_args__ = (
        CheckConstraint("risk IN ('LOW','MEDIUM','HIGH','EMERGENCY')", name="risk"),
        CheckConstraint(
            "recommended_urgency IN ('EMERGENCY','URGENT','ROUTINE')", name="recommended_urgency"
        ),
        CheckConstraint(
            "review_status IN ('NOT_REQUIRED','PENDING','AGREED','MODIFIED','ESCALATED')",
            name="review_status",
        ),
    )

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    encounter_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("encounters.id"), nullable=True, index=True
    )
    inputs_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    rules_version: Mapped[str] = mapped_column(String(32), nullable=False)
    risk: Mapped[str] = mapped_column(String(16), nullable=False)
    red_flags: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    conditions: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    advice_key: Mapped[str] = mapped_column(String(120), nullable=False)
    advice_text: Mapped[str] = mapped_column(Text, nullable=False)
    refer: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    recommended_urgency: Mapped[str] = mapped_column(String(16), nullable=False)
    asha_actions: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    asha_kit_medicines: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    self_care: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    call_108: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    llm_explanation: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    llm_model: Mapped[str | None] = mapped_column(String(64), nullable=True)
    review_status: Mapped[str] = mapped_column(String(16), nullable=False, default="NOT_REQUIRED")
    reviewer_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reviewer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
