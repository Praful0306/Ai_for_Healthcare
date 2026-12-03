"""In-app notifications service."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.contracts.schemas import Notification as NotificationSchema
from app.core.errors import NotFound
from app.core.time import utcnow
from app.modules.notifications.models import Notification


def notify(db: Session, user_id: UUID, title: str, body: str, link: str | None) -> UUID:
    """Persist an already-localised in-app notification for a user."""
    item = Notification(
        user_id=user_id,
        title=title[:200],
        body=body,
        link=link,
    )
    db.add(item)
    db.flush()
    return item.id


def list_for_user(db: Session, actor: Actor) -> list[NotificationSchema]:
    """Return recent notifications for the authenticated user."""
    if actor.user_id is None:
        return []
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == actor.user_id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).all()
    return [NotificationSchema.model_validate(r) for r in rows]


def mark_read(db: Session, actor: Actor, notification_id: UUID) -> None:
    """Mark a single notification as read by its owner."""
    if actor.user_id is None:
        raise NotFound("Notification not found.")
    row = db.scalar(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == actor.user_id
        )
    )
    if row is None:
        raise NotFound("Notification not found.")
    if row.read_at is None:
        row.read_at = utcnow()
        db.flush()


def mark_all_read(db: Session, actor: Actor) -> None:
    """Mark all unread notifications as read for the authenticated user."""
    if actor.user_id is None:
        return
    db.execute(
        update(Notification)
        .where(Notification.user_id == actor.user_id, Notification.read_at.is_(None))
        .values(read_at=utcnow())
    )
    db.flush()
