"""Transactional outbox event emission service."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.contracts.schemas import EventType
from app.modules.events.models import DomainEvent

_AGGREGATE_MAP: dict[EventType, tuple[str, str]] = {
    "REFERRAL_CREATED": ("referral", "referral_id"),
    "REFERRAL_RESPONDED": ("referral", "referral_id"),
    "CONSULTATION_SIGNED": ("consultation", "consultation_id"),
    "ACCESS_GRANT_CREATED": ("access_grant", "grant_id"),
    "PATIENT_REGISTERED": ("patient", "patient_id"),
    "APPOINTMENT_BOOKED": ("appointment", "appointment_id"),
    "APPOINTMENT_RESCHEDULED": ("appointment", "appointment_id"),
    "APPOINTMENT_CANCELLED": ("appointment", "appointment_id"),
}


def emit(db: Session, type: EventType, payload: dict[str, Any]) -> None:
    """Insert a domain_events row inside the caller's database transaction."""
    aggregate, id_key = _AGGREGATE_MAP.get(type, ("domain", "id"))
    raw_id = payload.get(id_key)
    aggregate_id: UUID | None = None
    if raw_id is not None:
        try:
            aggregate_id = raw_id if isinstance(raw_id, UUID) else UUID(str(raw_id))
        except ValueError:
            aggregate_id = None

    event = DomainEvent(
        type=type,
        aggregate=aggregate,
        aggregate_id=aggregate_id,
        payload=dict(payload),
    )
    db.add(event)
    db.flush()
