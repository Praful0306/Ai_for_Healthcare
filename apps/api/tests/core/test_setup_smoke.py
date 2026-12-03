"""Wave 1 setup smoke tests for core, health, errors, IDs, and RLS."""

from __future__ import annotations

from app.core.ids import (
    generate_access_code,
    generate_asha_id,
    generate_public_code,
    new_uuid,
    verify_asha_id,
    verify_public_code,
)
from app.core.logging import mask_phone
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    sign_hmac,
    verify_hmac,
    verify_password,
)
from app.db.session import SessionLocal, set_rls_vars
from app.main import app
from fastapi.testclient import TestClient
from sqlalchemy import text

client = TestClient(app)


def test_health_and_ready() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
    assert resp.headers.get("X-Request-ID")

    ready = client.get("/api/v1/ready")
    assert ready.status_code == 200
    assert ready.json() == {"status": "ok"}


def test_ids_and_codes() -> None:
    for prefix in ("SH", "DR", "AD"):
        code = generate_public_code(prefix)
        assert verify_public_code(code, prefix)
        assert verify_public_code(code.replace("-", ""), prefix)

    asha_id = generate_asha_id()
    assert asha_id.startswith("AS-")
    assert verify_asha_id(asha_id)

    raw_code, digest = generate_access_code()
    assert len(raw_code.replace("-", "")) == 8
    assert len(digest) == 64


def test_security_and_masking() -> None:
    hashed = hash_password("Sahayak@2026")
    assert verify_password("Sahayak@2026", hashed)
    assert not verify_password("wrong", hashed)

    uid = new_uuid()
    sid = new_uuid()
    token = create_access_token(user_id=uid, role="asha", session_id=sid, token_version=1)
    claims = decode_access_token(token)
    assert claims["sub"] == str(uid)
    assert claims["role"] == "asha"

    sig = sign_hmac("secret", "msg")
    assert verify_hmac("secret", "msg", sig)
    assert not verify_hmac("secret", "tampered", sig)

    assert mask_phone("+919876543221") == "98******21"
    assert mask_phone(None) is None


def test_rls_and_voice_budget_seed() -> None:
    with SessionLocal() as db:
        set_rls_vars(db, user_id=None, role="anonymous")
        count = db.scalar(text("SELECT count(*) FROM patients"))
        assert count == 0

        budget = db.execute(
            text("SELECT total_minutes_cap, daily_minutes_cap FROM voice_budget WHERE id = 1")
        ).first()
        assert budget is not None
        assert float(budget[0]) == 1.5
        assert float(budget[1]) == 1.5
