"""Append-only audit logging service."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.core.logging import get_request_id, redact_dict
from app.modules.audit.models import AuditLog
from app.modules.auth.models import User


def log(
    db: Session,
    actor: Actor,
    action: str,
    entity_type: str,
    entity_id: str | None,
    patient_id: UUID | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Append an audit log row inside the caller's transaction."""
    actor_name: str | None = actor.role
    if actor.user_id is not None:
        db_name = db.scalar(select(User.full_name).where(User.id == actor.user_id))
        if db_name:
            actor_name = db_name

    entry = AuditLog(
        actor_user_id=actor.user_id,
        actor_name=actor_name,
        actor_role=actor.role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        patient_id=patient_id,
        request_id=get_request_id(),
        metadata_json=redact_dict(metadata) if metadata else {},
    )
    db.add(entry)
    db.flush()
