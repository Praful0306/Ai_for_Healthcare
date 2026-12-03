"""ASHA task ORM model."""

from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin


class Task(Base, SyncableMixin):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint(
            "type IN ('ANC_DUE','VACCINE_DUE','FOLLOW_UP','REFERRAL_CHECK',"
            "'HIGH_RISK_VISIT','REMIND_PATIENT','CUSTOM')",
            name="type",
        ),
        CheckConstraint("status IN ('PENDING','DONE','CANCELLED')", name="status"),
        CheckConstraint("source IN ('AUTO','DOCTOR','MANUAL','AUTOMATION')", name="source"),
    )

    assignee_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True, index=True
    )
    type: Mapped[str] = mapped_column(String(24), nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="PENDING")
    source: Mapped[str] = mapped_column(String(16), nullable=False)
    source_ref: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
