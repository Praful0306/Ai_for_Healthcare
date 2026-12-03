"""Sync SQLAlchemy engine and transaction-scoped RLS session helpers."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_size=5,
    pool_pre_ping=True,
    connect_args={"prepare_threshold": None, "connect_timeout": 10},
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def set_rls_vars(
    db: Session,
    *,
    user_id: UUID | None = None,
    role: str = "anonymous",
    voice_call_id: UUID | None = None,
) -> None:
    """Set transaction-local Postgres RLS session variables via set_config(..., true)."""
    db.execute(
        text(
            "SELECT "
            "set_config('app.user_id', :uid, true), "
            "set_config('app.role', :role, true), "
            "set_config('app.voice_call_id', :vcid, true)"
        ),
        {
            "uid": str(user_id) if user_id is not None else "",
            "role": role,
            "vcid": str(voice_call_id) if voice_call_id is not None else "",
        },
    )


def get_db() -> Iterator[Session]:
    """FastAPI dependency providing one SQLAlchemy transaction per request."""
    db = SessionLocal()
    try:
        set_rls_vars(db, user_id=None, role="anonymous", voice_call_id=None)
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@contextmanager
def system_session() -> Iterator[Session]:
    """Context manager running a transaction with app.role='system' for internal jobs."""
    db = SessionLocal()
    try:
        set_rls_vars(db, user_id=None, role="system", voice_call_id=None)
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@contextmanager
def voice_session(call_id: UUID) -> Iterator[Session]:
    """Context manager running a transaction scoped to a single OmniDimension voice call."""
    db = SessionLocal()
    try:
        set_rls_vars(db, user_id=None, role="voice", voice_call_id=call_id)
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
