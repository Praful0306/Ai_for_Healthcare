"""Auth, onboarding, and preference endpoints (A2-A10)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.authz.deps import Actor, get_actor, require_role
from app.contracts.schemas import (
    AuthResponse,
    ChangePasswordRequest,
    CitizenOnboardingRequest,
    LoginRequest,
    Me,
    Ok,
    PreferencesUpdate,
    RegisterRequest,
    UsernameAvailability,
)
from app.core.config import settings
from app.core.ratelimit import limiter
from app.db.session import get_db
from app.modules.auth import service

router = APIRouter(tags=["auth"])

_COOKIE_NAME = "sahayak_rt"
_COOKIE_PATH = "/api/v1/auth"


def _set_refresh_cookie(response: Response, token: str, max_age: int) -> None:
    response.set_cookie(
        key=_COOKIE_NAME,
        value=token,
        max_age=max_age,
        httponly=True,
        secure=settings.is_prod,
        samesite="lax",
        path=_COOKIE_PATH,
    )


@router.post("/auth/register", response_model=AuthResponse)
@limiter.limit("5/hour")
def register(
    request: Request,
    response: Response,
    body: RegisterRequest,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Register a citizen or doctor account."""
    ip = request.client.host if request.client else None
    auth_resp, rt, ttl = service.register_user(
        db, body, ip=ip, user_agent=request.headers.get("User-Agent")
    )
    db.commit()
    _set_refresh_cookie(response, rt, ttl)
    return auth_resp


@router.post("/auth/login", response_model=AuthResponse)
@limiter.limit("10/minute")
def login(
    request: Request,
    response: Response,
    body: LoginRequest,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Authenticate with email, username, or ASHA ID."""
    ip = request.client.host if request.client else None
    auth_resp, rt, ttl = service.login_user(
        db, body, ip=ip, user_agent=request.headers.get("User-Agent")
    )
    db.commit()
    _set_refresh_cookie(response, rt, ttl)
    return auth_resp


@router.post("/auth/refresh", response_model=AuthResponse)
def refresh(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Rotate refresh cookie and issue new access token."""
    ip = request.client.host if request.client else None
    auth_resp, rt, ttl = service.refresh_session(
        db, request.cookies.get(_COOKIE_NAME), ip=ip, user_agent=request.headers.get("User-Agent")
    )
    db.commit()
    _set_refresh_cookie(response, rt, ttl)
    return auth_resp


@router.post("/auth/logout", response_model=Ok)
def logout(
    request: Request,
    response: Response,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Ok:
    """Revoke refresh session and clear cookie."""
    service.logout_session(db, actor, request.cookies.get(_COOKIE_NAME))
    db.commit()
    response.delete_cookie(key=_COOKIE_NAME, path=_COOKIE_PATH)
    return Ok()


@router.post("/auth/change-password", response_model=AuthResponse)
def change_password(
    request: Request,
    response: Response,
    body: ChangePasswordRequest,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Change password (allowed for INVITED users) and rotate session."""
    ip = request.client.host if request.client else None
    auth_resp, rt, ttl = service.change_password(
        db, actor, body, ip=ip, user_agent=request.headers.get("User-Agent")
    )
    db.commit()
    _set_refresh_cookie(response, rt, ttl)
    return auth_resp


@router.get("/auth/me", response_model=Me)
def me(actor: Actor = Depends(get_actor), db: Session = Depends(get_db)) -> Me:
    """Return authenticated user profile and onboarding state."""
    return service.get_me(db, actor)


@router.get("/users/username-available", response_model=UsernameAvailability)
def username_available(
    u: str = Query(min_length=1, max_length=64),
    db: Session = Depends(get_db),
) -> UsernameAvailability:
    """Check if a username is valid and available."""
    return service.check_username_available(db, u)


@router.post("/onboarding/citizen", response_model=Me)
def onboarding_citizen(
    body: CitizenOnboardingRequest,
    actor: Actor = Depends(require_role("citizen")),
    db: Session = Depends(get_db),
) -> Me:
    """Complete citizen onboarding and create self-patient with Health ID."""
    return service.complete_citizen_onboarding(db, actor, body)


@router.patch("/me/preferences", response_model=Me)
def patch_preferences(
    body: PreferencesUpdate,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Me:
    """Update authenticated user's language and notification preferences."""
    return service.update_my_preferences(db, actor, body)
