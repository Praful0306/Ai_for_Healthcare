"""Referrals and frozen referral packet ORM models."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin, UUIDPrimaryKeyMixin


class Referral(Base, SyncableMixin):
    __tablename__ = "referrals"
    __table_args__ = (
        CheckConstraint("urgency IN ('EMERGENCY','URGENT','ROUTINE')", name="urgency"),
        CheckConstraint(
            "reason_category IN ('SUSPECTED_PREECLAMPSIA','HIGH_FEVER','NEWBORN_DANGER',"
            "'LAB_ABNORMALITY','RESPIRATORY_DISTRESS','SEVERE_ANAEMIA','OTHER')",
            name="reason_category",
        ),
        CheckConstraint(
            "status IN ('CREATED','ACKNOWLEDGED','BOOKED','SEEN','CLOSED','CANCELLED')",
            name="status",
        ),
    )

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    triage_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("triage_assessments.id"), nullable=True
    )
    from_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    to_facility_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("facilities.id"), nullable=False, index=True
    )
    to_doctor_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True
    )
    urgency: Mapped[str] = mapped_column(String(16), nullable=False)
    reason_category: Mapped[str] = mapped_column(String(32), nullable=False)
    reason_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="CREATED")
    appointment_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True, index=True
    )
    access_code_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("access_codes.id"), nullable=True
    )
    doctor_response: Mapped[str | None] = mapped_column(Text, nullable=True)
    advice_for_asha: Mapped[str | None] = mapped_column(Text, nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ReferralPacket(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "referral_packets"

    referral_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("referrals.id"), unique=True, nullable=False
    )
    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    content: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    pdf_file_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
