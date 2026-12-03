"""Doctor consultation and prescription ORM model."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Date, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin


class Consultation(Base, SyncableMixin):
    __tablename__ = "consultations"

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    doctor_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    referral_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("referrals.id"), nullable=True
    )
    appointment_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    subjective: Mapped[str] = mapped_column(Text, nullable=False)
    objective: Mapped[str] = mapped_column(Text, nullable=False)
    assessment: Mapped[str] = mapped_column(Text, nullable=False)
    plan: Mapped[str] = mapped_column(Text, nullable=False)
    diagnosis_text: Mapped[str] = mapped_column(Text, nullable=False)
    advice_for_asha: Mapped[str | None] = mapped_column(Text, nullable=True)
    follow_up_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    prescription: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    signed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
