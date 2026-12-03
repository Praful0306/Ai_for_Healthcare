"""UUIDv7 primary keys, Crockford/Luhn public codes, and access code generation."""

from __future__ import annotations

import hashlib
import secrets
from typing import Literal
from uuid import UUID

import uuid_utils

CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
_CROCKFORD_INDEX = {ch: idx for idx, ch in enumerate(CROCKFORD)}


def new_uuid() -> UUID:
    """Generate a time-ordered UUIDv7 as a standard library UUID."""
    return UUID(bytes=uuid_utils.uuid7().bytes)


def normalize_code(code: str) -> str:
    """Uppercase and strip hyphens/spaces from a public or access code."""
    return code.strip().upper().replace("-", "").replace(" ", "")


def _crockford_check_char(payload: str) -> str:
    """Compute weighted mod-32 Crockford check character over a 7-char payload."""
    total = 0
    for idx, ch in enumerate(payload):
        val = _CROCKFORD_INDEX[ch]
        total += val * (idx + 1)
    return CROCKFORD[total % 32]


def generate_public_code(prefix: Literal["SH", "DR", "AD"]) -> str:
    """Generate a Crockford Base32 public code with mod-32 check char: PREFIX-XXXX-XXXX."""
    body = "".join(secrets.choice(CROCKFORD) for _ in range(7))
    full = body + _crockford_check_char(body)
    return f"{prefix}-{full[:4]}-{full[4:]}"


def verify_public_code(code: str, expected_prefix: str | None = None) -> bool:
    """Verify check character on a SH/DR/AD Crockford public code."""
    norm = normalize_code(code)
    if len(norm) != 10:
        return False
    prefix, body, check = norm[:2], norm[2:9], norm[9]
    if expected_prefix and prefix != expected_prefix:
        return False
    if prefix not in {"SH", "DR", "AD"}:
        return False
    if any(ch not in _CROCKFORD_INDEX for ch in body + check):
        return False
    return _crockford_check_char(body) == check


def _luhn_check_digit(digits: str) -> str:
    """Compute Luhn check digit for a numeric string."""
    total = 0
    for idx, ch in enumerate(reversed(digits)):
        num = int(ch)
        if idx % 2 == 0:
            num *= 2
            if num > 9:
                num -= 9
        total += num
    return str((10 - (total % 10)) % 10)


def generate_asha_id() -> str:
    """Generate keypad-friendly ASHA ID with Luhn check digit: AS-NNNN-NNNN."""
    digits = "".join(str(secrets.randbelow(10)) for _ in range(7))
    full = digits + _luhn_check_digit(digits)
    return f"AS-{full[:4]}-{full[4:]}"


def verify_asha_id(code: str) -> bool:
    """Verify Luhn check digit of an AS-NNNN-NNNN ASHA ID."""
    norm = normalize_code(code)
    if len(norm) != 10 or not norm.startswith("AS"):
        return False
    body = norm[2:]
    if not body.isdigit():
        return False
    return _luhn_check_digit(body[:7]) == body[7]


def generate_access_code() -> tuple[str, str]:
    """Generate 8-char CSPRNG Crockford access code (XXXX-XXXX) and its SHA-256 hash."""
    raw = "".join(secrets.choice(CROCKFORD) for _ in range(8))
    formatted = f"{raw[:4]}-{raw[4:]}"
    return formatted, hash_access_code(raw)


def hash_access_code(code: str) -> str:
    """Return SHA-256 hex digest of a normalized access code."""
    norm = normalize_code(code)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()
