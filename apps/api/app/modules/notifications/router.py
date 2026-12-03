"""In-app notifications endpoints (A55)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.authz.deps import Actor, get_actor
from app.contracts.schemas import Notification, Ok
from app.db.session import get_db
from app.modules.notifications import service

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[Notification])
def list_notifications(
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> list[Notification]:
    """List current user's notifications."""
    return service.list_for_user(db, actor)


@router.post("/{notification_id}/read", response_model=Ok)
def read_notification(
    notification_id: UUID,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Ok:
    """Mark one notification as read."""
    service.mark_read(db, actor, notification_id)
    return Ok()


@router.post("/read-all", response_model=Ok)
def read_all_notifications(
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Ok:
    """Mark all notifications as read."""
    service.mark_all_read(db, actor)
    return Ok()
