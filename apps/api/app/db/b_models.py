"""ORM models for Agent B's tables (scheduling, automation, voice, assistant)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, SyncableMixin, TimestampMixin, UUIDPrimaryKeyMixin


class DoctorAvailability(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "doctor_availability"
    __table_args__ = (
        CheckConstraint("day_of_week BETWEEN 0 AND 6", name="day_of_week"),
        CheckConstraint("mode IN ('IN_PERSON','TELECONSULT')", name="mode"),
    )

    doctor_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time: Mapped[str] = mapped_column(String(5), nullable=False)
    end_time: Mapped[str] = mapped_column(String(5), nullable=False)
    slot_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="IN_PERSON")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class AvailabilityException(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "availability_exceptions"

    doctor_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exception_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    start_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    end_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Appointment(Base, SyncableMixin):
    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint("mode IN ('IN_PERSON','TELECONSULT')", name="mode"),
        CheckConstraint(
            "status IN ('BOOKED','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED','NO_SHOW')",
            name="status",
        ),
        CheckConstraint(
            "booked_by_kind IN ('CITIZEN','ASHA','DOCTOR','AUTOMATION','VOICE_AGENT')",
            name="booked_by_kind",
        ),
        CheckConstraint(
            "confirmation_status IN ('PENDING','CONFIRMED_BY_PATIENT','NO_RESPONSE')",
            name="confirmation_status",
        ),
        Index(
            "uq_appointments_doctor_slot",
            "doctor_user_id",
            "slot_start",
            unique=True,
            postgresql_where=text("status <> 'CANCELLED'"),
        ),
    )

    patient_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=False, index=True
    )
    doctor_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    facility_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("facilities.id"), nullable=False
    )
    slot_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    slot_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="IN_PERSON")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="BOOKED")
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    booked_by_kind: Mapped[str] = mapped_column(String(16), nullable=False)
    booked_by_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    referral_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("referrals.id"), nullable=True
    )
    confirmation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING")


class MessageJob(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "message_jobs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PLANNED','IN_PROGRESS','DELIVERED','ACKED',"
            "'FAILED','CANCELLED','EXPIRED')",
            name="status",
        ),
    )

    kind: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    recipient_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    recipient_patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True
    )
    context: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    not_before: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="PLANNED", index=True)
    dedupe_key: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    lease_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    channel_plan: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)


class MessageDelivery(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "message_deliveries"
    __table_args__ = (
        CheckConstraint("channel IN ('IN_APP','PUSH','EMAIL','VOICE','ASHA_TASK')", name="channel"),
    )

    job_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("message_jobs.id", ondelete="CASCADE"), nullable=False
    )
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    provider_ref: Mapped[str | None] = mapped_column(String(160), nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    acked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class PushSubscription(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "push_subscriptions"

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(Text, nullable=False)
    auth: Mapped[str] = mapped_column(Text, nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class VoiceCall(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "voice_calls"
    __table_args__ = (
        CheckConstraint("language IN ('kn','hi','en')", name="language"),
        CheckConstraint(
            "status IN ('QUEUED','DISPATCHED','IN_PROGRESS','COMPLETED','NO_ANSWER',"
            "'BUSY','FAILED','VOICEMAIL','CANCELED','FAILED_NO_WEBHOOK','SIMULATED')",
            name="status",
        ),
    )

    message_job_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("message_jobs.id"), nullable=True
    )
    patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True, index=True
    )
    call_type: Mapped[str] = mapped_column(String(48), nullable=False)
    to_number_masked: Mapped[str] = mapped_column(String(32), nullable=False)
    to_number_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(4), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="QUEUED")
    omnidim_request_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    omnidim_call_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    call_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    allowed_tools: Mapped[list[str]] = mapped_column(
        ARRAY(String(48)), nullable=False, default=list
    )
    slot_options: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    appointment_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_sec: Mapped[int | None] = mapped_column(Integer, nullable=True)
    billed_minutes: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    outcome: Mapped[str | None] = mapped_column(String(48), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    needs_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class VoiceToolInvocation(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "voice_tool_invocations"
    __table_args__ = (
        UniqueConstraint("call_id", "tool", "args_hash", name="uq_voice_tool_call_args"),
    )

    call_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("voice_calls.id", ondelete="CASCADE"), nullable=False
    )
    tool: Mapped[str] = mapped_column(String(48), nullable=False)
    args_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    request: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    result: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class VoiceBudget(Base):
    __tablename__ = "voice_budget"
    __table_args__ = (CheckConstraint("id = 1", name="singleton_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    total_minutes_cap: Mapped[float] = mapped_column(Float, nullable=False, default=1.5)
    daily_minutes_cap: Mapped[float] = mapped_column(Float, nullable=False, default=1.5)
    minutes_used_total: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    minutes_used_today: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    minutes_reserved: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    day: Mapped[date] = mapped_column(Date, nullable=False)
    kill_switch: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class VoiceWebhookEvent(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "voice_webhook_events"

    omnidim_call_id: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    payload_redacted: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)


class AssistantSession(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "assistant_sessions"
    __table_args__ = (CheckConstraint("language IN ('kn','hi','en')", name="language"),)

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True
    )
    language: Mapped[str] = mapped_column(String(4), nullable=False)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class AssistantTurn(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "assistant_turns"
    __table_args__ = (CheckConstraint("role IN ('user','assistant')", name="role"),)

    session_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("assistant_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("patients.id"), nullable=True, index=True
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    intent: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tool_used: Mapped[str | None] = mapped_column(String(64), nullable=True)
    audio_file_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    proposed_action: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    action_confirmed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class TtsCache(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "tts_cache"
    __table_args__ = (CheckConstraint("language IN ('kn','hi','en')", name="language"),)

    cache_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    language: Mapped[str] = mapped_column(String(4), nullable=False)
    voice: Mapped[str] = mapped_column(String(32), nullable=False)
    file_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    s3_key: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class JobRun(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "job_runs"
    __table_args__ = (UniqueConstraint("job_name", "window_start", name="uq_job_runs_window"),)

    job_name: Mapped[str] = mapped_column(String(64), nullable=False)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    processed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="RUNNING")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
