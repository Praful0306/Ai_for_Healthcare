"""Authentication and role authorization FastAPI dependencies."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal, cast
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AuthError, DoctorNotVerified, Forbidden
from app.core.security import decode_access_token
from app.core.time import utcnow
from app.db.session import get_db, set_rls_vars
from app.modules.auth.models import AuthSession, DoctorProfile, User

ActorRole = Literal["citizen", "asha", "doctor", "admin", "system", "voice"]

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class Actor:
    """Authenticated caller identity bound to the current transaction."""

    user_id: UUID | None
    role: ActorRole
    voice_call_id: UUID | None = None


def get_actor(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Actor:
    """Validate Bearer JWT, verify user/session state in DB, and bind RLS vars."""
    if credentials is None or not credentials.credentials:
        raise AuthError("Authentication required.")

    payload = decode_access_token(credentials.credentials)
    try:
        user_id = UUID(str(payload["sub"]))
        session_id = UUID(str(payload["sid"]))
        token_ver = int(payload["ver"])
    except (KeyError, ValueError, TypeError) as exc:
        raise AuthError("Invalid access token claims.") from exc

    user = db.get(User, user_id)
    if user is None:
        raise AuthError("User not found.")
    if user.status == "DEACTIVATED":
        raise AuthError("Account deactivated.", code="AUTH_ACCOUNT_DEACTIVATED")
    if user.status == "LOCKED" or (user.locked_until and user.locked_until > utcnow()):
        raise AuthError("Account locked.", code="AUTH_ACCOUNT_LOCKED")
    if user.token_version != token_ver:
        raise AuthError("Session invalidated.", code="AUTH_TOKEN_EXPIRED")

    session = db.get(AuthSession, session_id)
    if (
        session is None
        or session.user_id != user.id
        or session.revoked_at is not None
        or session.expires_at <= utcnow()
    ):
        raise AuthError("Session expired or revoked.", code="AUTH_TOKEN_EXPIRED")

    role = cast(ActorRole, user.role)
    request.state.user_id = str(user.id)
    set_rls_vars(db, user_id=user.id, role=role)
    return Actor(user_id=user.id, role=role)


def require_role(*roles: str, verified_doctor: bool = False) -> Callable[..., Actor]:
    """Dependency factory enforcing allowed roles and optional doctor approval."""

    def _dependency(
        actor: Actor = Depends(get_actor),
        db: Session = Depends(get_db),
    ) -> Actor:
        if actor.role not in roles:
            raise Forbidden("Insufficient role permissions.")
        if actor.user_id is not None:
            must_change = db.scalar(
                select(User.must_change_password).where(User.id == actor.user_id)
            )
            if must_change:
                raise Forbidden(
                    "Password change required before accessing this resource.",
                    code="AUTH_PASSWORD_CHANGE_REQUIRED",
                )
        if verified_doctor and actor.role == "doctor":
            if actor.user_id is None:
                raise DoctorNotVerified()
            status = db.scalar(
                select(DoctorProfile.verification_status).where(
                    DoctorProfile.user_id == actor.user_id
                )
            )
            if status != "APPROVED":
                raise DoctorNotVerified()
        return actor

    return _dependency
