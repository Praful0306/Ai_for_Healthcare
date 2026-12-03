"""Argon2id password hashing, JWT access tokens, refresh tokens, and HMAC helpers."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import timedelta
from typing import Any
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import settings
from app.core.errors import AuthError
from app.core.time import utcnow

_password_hasher = PasswordHasher()


def hash_password(plain: str) -> str:
    """Hash a plaintext password using argon2id."""
    return _password_hasher.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    """Verify a plaintext password against an argon2id hash."""
    if not hashed:
        return False
    try:
        return _password_hasher.verify(hashed, plain)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(
    *,
    user_id: UUID,
    role: str,
    session_id: UUID,
    token_version: int,
    expires_minutes: int | None = None,
) -> str:
    """Create a signed HS256 JWT access token with standard Sahayak claims."""
    now = utcnow()
    ttl = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_MINUTES
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "sid": str(session_id),
        "ver": token_version,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token, raising AuthError on failure."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
        return dict(payload)
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("Access token expired.", code="AUTH_TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthError("Invalid access token.", code="AUTH_INVALID_CREDENTIALS") from exc


def hash_token(token: str) -> str:
    """Return SHA-256 hex digest of a raw secret token."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_refresh_token() -> tuple[str, str]:
    """Generate a 256-bit random refresh token and its SHA-256 hex hash."""
    raw = secrets.token_urlsafe(32)
    return raw, hash_token(raw)


def sign_hmac(secret: str, message: str) -> str:
    """Create a hex HMAC-SHA256 signature."""
    return hmac.new(secret.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_hmac(secret: str, message: str, signature: str) -> bool:
    """Constant-time verification of a hex HMAC-SHA256 signature."""
    expected = sign_hmac(secret, message)
    return hmac.compare_digest(expected, signature)
