"""Authentication, onboarding, and user preferences business logic."""

from __future__ import annotations

from datetime import timedelta
from uuid import UUID

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.contracts.schemas import (
    AuthResponse,
    ChangePasswordRequest,
    CitizenOnboardingRequest,
    LoginRequest,
    Me,
    PreferencesUpdate,
    RegisterRequest,
    UsernameAvailability,
)
from app.core.errors import AuthError, Conflict, NotFound, ValidationErr
from app.core.ids import generate_public_code
from app.core.security import hash_password, hash_token, verify_password
from app.core.time import utcnow
from app.db.session import set_rls_vars, system_session
from app.modules.audit import service as audit_service
from app.modules.auth.helpers import (
    build_me,
    create_session_and_tokens,
    get_or_create_prefs,
    normalize_login_identifier,
    normalize_phone,
    username_exists,
    validate_username,
)
from app.modules.auth.models import AshaVillage, AuthSession, User, UserPreference
from app.modules.events import service as events_service
from app.modules.facilities.models import Village
from app.modules.patients.models import Patient


def register_user(
    db: Session,
    body: RegisterRequest,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str, int]:
    """Register a citizen or doctor (role is strictly derived from intent)."""
    if body.intent not in ("citizen", "doctor"):
        raise ValidationErr("Invalid registration intent.")

    email = body.email.strip().lower() if body.email else None
    username = validate_username(body.username) if body.username else None
    phone = normalize_phone(body.phone)
    if not email and not username:
        raise ValidationErr("Either email or username is required.")

    if email and db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise Conflict("Email is already registered.")
    if username and username_exists(db, username):
        raise Conflict("Username is already taken.", code="USERNAME_TAKEN")

    user = User(
        role=body.intent,
        status="ACTIVE",
        username=username,
        email=email,
        phone=phone,
        password_hash=hash_password(body.password),
        full_name=body.full_name.strip(),
        must_change_password=False,
    )
    db.add(user)
    db.flush()
    db.add(UserPreference(user_id=user.id, preferred_language=body.preferred_language))
    db.flush()

    token, expires_in, raw_rt, rt_ttl, _ = create_session_and_tokens(
        db, user, ip=ip, user_agent=user_agent
    )
    set_rls_vars(db, user_id=user.id, role=user.role)
    me = build_me(db, user)
    return AuthResponse(access_token=token, expires_in=expires_in, me=me), raw_rt, rt_ttl


def _record_failed_login(user_id: UUID) -> bool:
    """Persist failed login count in an isolated transaction; return True if now locked."""
    now = utcnow()
    with system_session() as sdb:
        u = sdb.get(User, user_id)
        if u is None:
            return False
        u.failed_login_count += 1
        if u.failed_login_count >= 5:
            u.locked_until = now + timedelta(minutes=15)
            u.failed_login_count = 0
            sdb.flush()
            return True
        sdb.flush()
        return False


def login_user(
    db: Session,
    body: LoginRequest,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str, int]:
    """Authenticate by email, username, or ASHA ID with lockout after 5 failures."""
    ident_lower, asha_code = normalize_login_identifier(body.identifier)
    conditions = [
        func.lower(User.email) == ident_lower,
        func.lower(User.username) == ident_lower,
    ]
    if asha_code is not None:
        conditions.append(User.public_code == asha_code)

    user = db.scalar(select(User).where(or_(*conditions)))
    if user is None:
        raise AuthError("Invalid credentials.")

    now = utcnow()
    if user.status == "DEACTIVATED":
        raise AuthError("Account deactivated.", code="AUTH_ACCOUNT_DEACTIVATED")
    if user.status == "LOCKED" or (user.locked_until and user.locked_until > now):
        raise AuthError(
            "Account temporarily locked due to failed attempts.",
            code="AUTH_ACCOUNT_LOCKED",
        )

    if not user.password_hash or not verify_password(body.password, user.password_hash):
        locked = _record_failed_login(user.id)
        if locked:
            raise AuthError(
                "Account locked for 15 minutes after 5 failed attempts.",
                code="AUTH_ACCOUNT_LOCKED",
            )
        raise AuthError("Invalid credentials.")

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    db.flush()

    token, expires_in, raw_rt, rt_ttl, _ = create_session_and_tokens(
        db, user, ip=ip, user_agent=user_agent
    )
    actor = Actor(user_id=user.id, role=user.role)  # type: ignore[arg-type]
    set_rls_vars(db, user_id=user.id, role=user.role)
    audit_service.log(db, actor, "AUTH_LOGIN", "user", str(user.id))
    me = build_me(db, user)
    return AuthResponse(access_token=token, expires_in=expires_in, me=me), raw_rt, rt_ttl


def _handle_refresh_reuse(user_id: UUID) -> None:
    """Revoke all sessions and bump token_version on refresh token reuse detection."""
    now = utcnow()
    with system_session() as sdb:
        sdb.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        u = sdb.get(User, user_id)
        if u is not None:
            u.token_version += 1
        sdb.flush()


def refresh_session(
    db: Session,
    refresh_cookie: str | None,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str, int]:
    """Rotate refresh cookie and issue a fresh access token, detecting reuse."""
    if not refresh_cookie:
        raise AuthError("Missing refresh token.", code="AUTH_TOKEN_EXPIRED")

    token_hash = hash_token(refresh_cookie)
    session = db.scalar(select(AuthSession).where(AuthSession.refresh_token_hash == token_hash))
    if session is None:
        raise AuthError("Invalid refresh token.", code="AUTH_TOKEN_EXPIRED")

    if session.revoked_at is not None or session.replaced_by_session_id is not None:
        _handle_refresh_reuse(session.user_id)
        raise AuthError("Refresh token reuse detected.", code="AUTH_TOKEN_EXPIRED")

    if session.expires_at <= utcnow():
        raise AuthError("Refresh token expired.", code="AUTH_TOKEN_EXPIRED")

    user = db.get(User, session.user_id)
    if user is None or user.status == "DEACTIVATED":
        raise AuthError("Account deactivated.", code="AUTH_ACCOUNT_DEACTIVATED")

    token, expires_in, raw_rt, rt_ttl, new_session = create_session_and_tokens(
        db, user, ip=ip, user_agent=user_agent
    )
    session.revoked_at = utcnow()
    session.replaced_by_session_id = new_session.id
    db.flush()

    set_rls_vars(db, user_id=user.id, role=user.role)
    me = build_me(db, user)
    return AuthResponse(access_token=token, expires_in=expires_in, me=me), raw_rt, rt_ttl


def logout_session(db: Session, actor: Actor, refresh_cookie: str | None) -> None:
    """Revoke the current refresh session if present."""
    now = utcnow()
    if refresh_cookie:
        rt_hash = hash_token(refresh_cookie)
        db.execute(
            update(AuthSession)
            .where(AuthSession.refresh_token_hash == rt_hash, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
    elif actor.user_id is not None:
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == actor.user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
    db.flush()


def change_password(
    db: Session,
    actor: Actor,
    body: ChangePasswordRequest,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str, int]:
    """Change user password, transition INVITED -> ACTIVE, and issue fresh session."""
    if actor.user_id is None:
        raise AuthError("Authentication required.")
    user = db.get(User, actor.user_id)
    if user is None:
        raise NotFound("User not found.")

    if not user.password_hash or not verify_password(body.current_password, user.password_hash):
        raise AuthError("Current password is incorrect.")

    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    if user.status == "INVITED":
        user.status = "ACTIVE"
    user.token_version += 1

    now = utcnow()
    db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.flush()

    token, expires_in, raw_rt, rt_ttl, _ = create_session_and_tokens(
        db, user, ip=ip, user_agent=user_agent
    )
    audit_service.log(db, actor, "AUTH_PASSWORD_CHANGED", "user", str(user.id))
    me = build_me(db, user)
    return AuthResponse(access_token=token, expires_in=expires_in, me=me), raw_rt, rt_ttl


def get_me(db: Session, actor: Actor) -> Me:
    """Return full Me DTO for authenticated actor."""
    if actor.user_id is None:
        raise AuthError("Authentication required.")
    user = db.get(User, actor.user_id)
    if user is None:
        raise NotFound("User not found.")
    return build_me(db, user)


def check_username_available(db: Session, raw: str) -> UsernameAvailability:
    """Check if a username is valid, not reserved, and currently available."""
    try:
        uname = validate_username(raw)
    except ValidationErr as exc:
        return UsernameAvailability(
            username=raw.strip().lower(), available=False, reason=exc.message
        )
    if username_exists(db, uname):
        return UsernameAvailability(
            username=uname, available=False, reason="Username already taken."
        )
    return UsernameAvailability(username=uname, available=True)


def complete_citizen_onboarding(db: Session, actor: Actor, body: CitizenOnboardingRequest) -> Me:
    """Complete citizen onboarding: language, username, preferences, and self-patient."""
    if actor.user_id is None:
        raise AuthError("Authentication required.")
    user = db.get(User, actor.user_id)
    if user is None:
        raise NotFound("User not found.")

    uname = validate_username(body.username)
    if username_exists(db, uname, exclude_user_id=user.id):
        raise Conflict("Username is already taken.", code="USERNAME_TAKEN")

    village = db.get(Village, body.village_id)
    if village is None:
        raise NotFound("Village not found.")

    phone = normalize_phone(body.phone)
    user.username = uname
    user.full_name = body.full_name.strip()
    user.phone = phone

    now = utcnow()
    pref = get_or_create_prefs(db, user.id)
    pref.preferred_language = body.preferred_language
    pref.has_smartphone = body.has_smartphone
    pref.allow_ai_calls = body.allow_ai_calls
    pref.allow_ai_calls_at = now if body.allow_ai_calls else None
    pref.voice_gender_pref = body.voice_gender_pref
    pref.call_window_start = body.call_window_start
    pref.call_window_end = body.call_window_end

    patient = db.scalar(
        select(Patient).where(
            Patient.owner_user_id == user.id,
            Patient.guardian_patient_id.is_(None),
            Patient.deleted_at.is_(None),
        )
    )
    if patient is None:
        assigned_asha = db.scalar(
            select(AshaVillage.asha_user_id).where(AshaVillage.village_id == village.id).limit(1)
        )
        patient = Patient(
            health_id=generate_public_code("SH"),
            owner_user_id=user.id,
            full_name=user.full_name,
            dob=body.dob,
            age_years=body.age_years,
            sex=body.sex,
            phone=phone,
            village_id=village.id,
            assigned_asha_user_id=assigned_asha,
            registered_by=user.id,
            created_by=user.id,
            preferred_language=body.preferred_language,
            has_smartphone=body.has_smartphone,
            allow_ai_calls=body.allow_ai_calls,
            allow_ai_calls_at=now if body.allow_ai_calls else None,
            call_window_start=body.call_window_start,
            call_window_end=body.call_window_end,
            voice_gender_pref=body.voice_gender_pref,
        )
        db.add(patient)
        db.flush()
        events_service.emit(db, "PATIENT_REGISTERED", {"patient_id": str(patient.id)})
    else:
        patient.full_name = user.full_name
        patient.dob = body.dob
        patient.age_years = body.age_years
        patient.sex = body.sex
        patient.phone = phone
        patient.village_id = village.id
        patient.preferred_language = body.preferred_language
        patient.has_smartphone = body.has_smartphone
        patient.allow_ai_calls = body.allow_ai_calls
        patient.allow_ai_calls_at = now if body.allow_ai_calls else None
        patient.call_window_start = body.call_window_start
        patient.call_window_end = body.call_window_end
        patient.voice_gender_pref = body.voice_gender_pref
        patient.version += 1
        db.flush()

    return build_me(db, user)


def update_my_preferences(db: Session, actor: Actor, body: PreferencesUpdate) -> Me:
    """Update user preferences and mirror them to citizen self-patient if present."""
    if actor.user_id is None:
        raise AuthError("Authentication required.")
    user = db.get(User, actor.user_id)
    if user is None:
        raise NotFound("User not found.")

    pref = get_or_create_prefs(db, user.id)
    now = utcnow()
    updates = body.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(pref, field, val)
    if updates.get("allow_ai_calls") is True and pref.allow_ai_calls_at is None:
        pref.allow_ai_calls_at = now

    if user.role == "citizen":
        patient = db.scalar(
            select(Patient).where(
                Patient.owner_user_id == user.id,
                Patient.guardian_patient_id.is_(None),
                Patient.deleted_at.is_(None),
            )
        )
        if patient is not None:
            for field, val in updates.items():
                setattr(patient, field, val)
            if updates.get("allow_ai_calls") is True and patient.allow_ai_calls_at is None:
                patient.allow_ai_calls_at = now
            patient.version += 1

    db.flush()
    return build_me(db, user)
