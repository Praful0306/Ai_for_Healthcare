"""Helper functions for auth, phone/username normalization, and Me DTO construction."""

from __future__ import annotations

import re
from datetime import timedelta
from typing import cast

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.contracts.schemas import (
    DoctorVerificationStatus,
    Lang,
    Me,
    Preferences,
    Role,
    UserStatus,
    VoiceGenderPref,
)
from app.contracts.schemas import (
    Village as VillageSchema,
)
from app.core.config import settings
from app.core.errors import ValidationErr
from app.core.ids import normalize_code
from app.core.logging import mask_phone
from app.core.security import create_access_token, generate_refresh_token
from app.core.time import utcnow
from app.modules.auth.models import AshaVillage, AuthSession, DoctorProfile, User, UserPreference
from app.modules.facilities.models import Village
from app.modules.patients.models import Patient

_USERNAME_RE = re.compile(r"^[a-z0-9_.]{3,20}$")
_RESERVED_USERNAMES = frozenset(
    {
        "admin",
        "administrator",
        "root",
        "system",
        "sahayak",
        "asha",
        "doctor",
        "api",
        "support",
        "help",
        "null",
        "undefined",
    }
)


def normalize_phone(phone: str | None) -> str | None:
    """Normalize an Indian phone number to +91XXXXXXXXXX format."""
    if phone is None:
        return None
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91{digits}"
    if len(digits) == 12 and digits.startswith("91") and digits[2] in "6789":
        return f"+{digits}"
    if len(digits) == 10:
        return f"+91{digits}"
    if 10 <= len(digits) <= 15:
        return f"+{digits}"
    raise ValidationErr("Invalid phone number format.")


def validate_username(raw: str) -> str:
    """Validate and lowercase a username against format and reserved-word rules."""
    uname = raw.strip().lower()
    if not _USERNAME_RE.match(uname):
        raise ValidationErr(
            "Username must be 3-20 chars using lowercase letters, digits, '_' or '.'."
        )
    if uname in _RESERVED_USERNAMES:
        raise ValidationErr("This username is reserved.")
    return uname


def normalize_login_identifier(identifier: str) -> tuple[str, str | None]:
    """Return (lowered_identifier, formatted_asha_code_if_applicable)."""
    trimmed = identifier.strip()
    compact = normalize_code(trimmed)
    if len(compact) == 10 and compact.startswith("AS") and compact[2:].isdigit():
        return trimmed.lower(), f"AS-{compact[2:6]}-{compact[6:]}"
    return trimmed.lower(), None


def refresh_ttl_seconds(role: str) -> int:
    """Return refresh session lifetime in seconds based on user role."""
    if role == "asha":
        return settings.REFRESH_DAYS_ASHA * 86400
    if role == "admin":
        return settings.REFRESH_HOURS_ADMIN * 3600
    return settings.REFRESH_DAYS_DEFAULT * 86400


def get_or_create_prefs(db: Session, user_id: object) -> UserPreference:
    """Fetch UserPreference row or create default one for user."""
    pref = db.get(UserPreference, user_id)
    if pref is None:
        pref = UserPreference(user_id=user_id, preferred_language="en")
        db.add(pref)
        db.flush()
    return pref


def build_me(db: Session, user: User) -> Me:
    """Build the Me contract response for a user."""
    pref = get_or_create_prefs(db, user.id)
    prefs_dto = Preferences(
        preferred_language=cast(Lang, pref.preferred_language),
        has_smartphone=pref.has_smartphone,
        allow_ai_calls=pref.allow_ai_calls,
        allow_ai_calls_at=pref.allow_ai_calls_at,
        call_window_start=pref.call_window_start,
        call_window_end=pref.call_window_end,
        voice_gender_pref=cast(VoiceGenderPref, pref.voice_gender_pref),
        notify_push=pref.notify_push,
        notify_email=pref.notify_email,
    )

    self_patient_id = None
    doc_status: DoctorVerificationStatus | None = None
    assigned_villages: list[VillageSchema] = []
    onboarding_complete = False

    if user.role == "citizen":
        self_patient_id = db.scalar(
            select(Patient.id).where(
                Patient.owner_user_id == user.id,
                Patient.guardian_patient_id.is_(None),
                Patient.deleted_at.is_(None),
            )
        )
        onboarding_complete = bool(self_patient_id is not None and user.username)
    elif user.role == "doctor":
        doc_profile = db.get(DoctorProfile, user.id)
        if doc_profile is not None:
            doc_status = cast(DoctorVerificationStatus, doc_profile.verification_status)
            onboarding_complete = True
    elif user.role == "asha":
        v_rows = db.scalars(
            select(Village)
            .join(AshaVillage, AshaVillage.village_id == Village.id)
            .where(AshaVillage.asha_user_id == user.id)
            .order_by(Village.name)
        ).all()
        assigned_villages = [VillageSchema.model_validate(v) for v in v_rows]
        onboarding_complete = not user.must_change_password
    else:
        onboarding_complete = not user.must_change_password

    return Me(
        id=user.id,
        role=cast(Role, user.role),
        status=cast(UserStatus, user.status),
        username=user.username,
        public_code=user.public_code,
        email=user.email,
        phone_masked=mask_phone(user.phone),
        full_name=user.full_name,
        must_change_password=user.must_change_password,
        onboarding_complete=onboarding_complete,
        doctor_verification_status=doc_status,
        preferences=prefs_dto,
        self_patient_id=self_patient_id,
        assigned_villages=assigned_villages,
    )


def create_session_and_tokens(
    db: Session,
    user: User,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[str, int, str, int, AuthSession]:
    """Persist a new AuthSession and return (access_token, expires_in, raw_rt, rt_ttl, session)."""
    raw_rt, rt_hash = generate_refresh_token()
    rt_ttl = refresh_ttl_seconds(user.role)
    session = AuthSession(
        user_id=user.id,
        refresh_token_hash=rt_hash,
        expires_at=utcnow() + timedelta(seconds=rt_ttl),
        ip=ip,
        user_agent=user_agent[:255] if user_agent else None,
    )
    db.add(session)
    db.flush()

    access_token = create_access_token(
        user_id=user.id,
        role=user.role,
        session_id=session.id,
        token_version=user.token_version,
    )
    expires_in = settings.ACCESS_TOKEN_MINUTES * 60
    return access_token, expires_in, raw_rt, rt_ttl, session


def username_exists(db: Session, username: str, *, exclude_user_id: object | None = None) -> bool:
    """Check case-insensitive username existence."""
    stmt = select(User.id).where(func.lower(User.username) == username.lower())
    if exclude_user_id is not None:
        stmt = stmt.where(User.id != exclude_user_id)
    return db.scalar(stmt) is not None
