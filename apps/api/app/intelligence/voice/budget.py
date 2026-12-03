"""Voice budget guard: singleton tracking, reservation, charging, and kill switch."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.contracts.schemas import VoiceBudget, VoiceBudgetUpdate
from app.core.config import settings
from app.core.time import today_ist, utcnow
from app.db.b_models import VoiceBudget as VoiceBudgetModel

_USD_TO_INR = 85.0


def get_or_init_budget(db: Session, *, for_update: bool = False) -> VoiceBudgetModel:
    """Fetch singleton voice_budget row (id=1), resetting daily counter on IST day rollover."""
    stmt = select(VoiceBudgetModel).where(VoiceBudgetModel.id == 1)
    if for_update:
        stmt = stmt.with_for_update()
    row = db.scalar(stmt)
    today = today_ist()
    if row is None:
        row = VoiceBudgetModel(
            id=1,
            total_minutes_cap=settings.VOICE_TOTAL_MINUTES_CAP,
            daily_minutes_cap=settings.VOICE_TOTAL_MINUTES_CAP,
            minutes_used_total=0.0,
            minutes_used_today=0.0,
            minutes_reserved=0.0,
            day=today,
            kill_switch=False,
        )
        db.add(row)
        db.flush()
    elif row.day != today:
        row.day = today
        row.minutes_used_today = 0.0
        row.updated_at = utcnow()
        db.flush()
    return row


def to_budget_dto(row: VoiceBudgetModel) -> VoiceBudget:
    """Convert VoiceBudget ORM row to API schema."""
    rem_total = row.total_minutes_cap - row.minutes_used_total - row.minutes_reserved
    rem_daily = row.daily_minutes_cap - row.minutes_used_today - row.minutes_reserved
    remaining = max(0.0, round(min(rem_total, rem_daily), 4))
    estimated_inr = round(row.minutes_used_total * settings.VOICE_RATE_USD_PER_MIN * _USD_TO_INR, 2)
    return VoiceBudget(
        total_minutes_cap=row.total_minutes_cap,
        daily_minutes_cap=row.daily_minutes_cap,
        minutes_used_total=round(row.minutes_used_total, 4),
        minutes_used_today=round(row.minutes_used_today, 4),
        minutes_reserved=round(row.minutes_reserved, 4),
        remaining_minutes=remaining,
        estimated_cost_inr=estimated_inr,
        kill_switch=row.kill_switch,
        voice_mode=settings.VOICE_MODE,
    )


def can_afford_call(db: Session, *, priority: int, minutes: float | None = None) -> bool:
    """Read-only budget check used by channel policy before claiming a voice call."""
    if not settings.VOICE_ENABLED:
        return False
    row = get_or_init_budget(db, for_update=False)
    if row.kill_switch:
        return False
    req = minutes if minutes is not None else settings.VOICE_MAX_CALL_MINUTES
    rem_total = row.total_minutes_cap - row.minutes_used_total - row.minutes_reserved
    rem_daily = row.daily_minutes_cap - row.minutes_used_today - row.minutes_reserved
    remaining = min(rem_total, rem_daily)
    if remaining < req:
        return False
    return not (priority > 1 and (remaining - req) < settings.VOICE_RESERVE_FOR_PRIORITY1)


def reserve_minutes(db: Session, *, priority: int, minutes: float) -> bool:
    """Atomically reserve call minutes under row lock; returns False if exhausted/killed."""
    if not settings.VOICE_ENABLED:
        return False
    row = get_or_init_budget(db, for_update=True)
    if row.kill_switch:
        return False

    rem_total = row.total_minutes_cap - row.minutes_used_total - row.minutes_reserved
    rem_daily = row.daily_minutes_cap - row.minutes_used_today - row.minutes_reserved
    remaining = min(rem_total, rem_daily)
    if remaining < minutes:
        return False
    if priority > 1 and (remaining - minutes) < settings.VOICE_RESERVE_FOR_PRIORITY1:
        return False

    row.minutes_reserved = round(row.minutes_reserved + minutes, 4)
    row.updated_at = utcnow()
    db.flush()
    return True


def release_and_charge(db: Session, *, reserved_minutes: float, billed_minutes: float) -> None:
    """Release reserved minutes and charge actual billed minutes after webhook."""
    row = get_or_init_budget(db, for_update=True)
    row.minutes_reserved = max(0.0, round(row.minutes_reserved - reserved_minutes, 4))
    row.minutes_used_total = round(row.minutes_used_total + max(0.0, billed_minutes), 4)
    row.minutes_used_today = round(row.minutes_used_today + max(0.0, billed_minutes), 4)
    row.updated_at = utcnow()
    db.flush()


def update_budget(db: Session, body: VoiceBudgetUpdate) -> VoiceBudget:
    """Admin update of voice caps and emergency kill switch."""
    row = get_or_init_budget(db, for_update=True)
    if body.total_minutes_cap is not None:
        row.total_minutes_cap = body.total_minutes_cap
    if body.daily_minutes_cap is not None:
        row.daily_minutes_cap = body.daily_minutes_cap
    if body.kill_switch is not None:
        row.kill_switch = body.kill_switch
    row.updated_at = utcnow()
    db.flush()
    return to_budget_dto(row)
