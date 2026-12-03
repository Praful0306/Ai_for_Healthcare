"""Tests for Auth, Onboarding, Master Data, and Admin endpoints (A1-A21)."""

from __future__ import annotations

from uuid import UUID

from app.core.ids import generate_public_code
from app.core.security import hash_password
from app.db.session import system_session
from app.modules.auth.models import User, UserPreference
from app.modules.facilities.models import Facility, Village
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token


def _seed_master_and_admin() -> tuple[UUID, UUID, UUID]:
    with system_session() as db:
        fac = Facility(
            code="PHC-T1",
            name="PHC Garag",
            type="PHC",
            ownership="GOVT",
            district="Dharwad",
        )
        v1 = Village(code="V-G1", name="Garag", district="Dharwad", state="Karnataka")
        admin = User(
            role="admin",
            status="ACTIVE",
            username="admin_test",
            email="admin@test.local",
            public_code=generate_public_code("AD"),
            password_hash=hash_password("Admin@12345"),
            full_name="Test Admin",
            must_change_password=False,
        )
        db.add_all([fac, v1, admin])
        db.flush()
        db.add(UserPreference(user_id=admin.id, preferred_language="en"))
        db.flush()
        return fac.id, v1.id, admin.id


def test_register_prevents_role_escalation_and_onboards_citizen(client: TestClient) -> None:
    _, v_id, _ = _seed_master_and_admin()

    bad = client.post(
        "/api/v1/auth/register",
        json={
            "intent": "admin",
            "email": "hack@test.local",
            "password": "Password@123",
            "full_name": "Bad Actor",
        },
    )
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "VALIDATION_ERROR"

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "intent": "citizen",
            "email": "lakshmi@test.local",
            "password": "Password@123",
            "full_name": "Lakshmi",
            "preferred_language": "kn",
        },
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    assert reg.json()["me"]["role"] == "citizen"
    assert reg.json()["me"]["onboarding_complete"] is False

    avail = client.get("/api/v1/users/username-available?u=lakshmi_k")
    assert avail.status_code == 200
    assert avail.json()["available"] is True

    onb = client.post(
        "/api/v1/onboarding/citizen",
        headers=auth_headers(token),
        json={
            "preferred_language": "kn",
            "username": "lakshmi_k",
            "full_name": "Lakshmi K",
            "age_years": 28,
            "sex": "F",
            "phone": "9876543210",
            "village_id": str(v_id),
            "has_smartphone": False,
            "allow_ai_calls": True,
        },
    )
    assert onb.status_code == 200
    assert onb.json()["onboarding_complete"] is True
    assert onb.json()["self_patient_id"] is not None

    pref = client.patch(
        "/api/v1/me/preferences",
        headers=auth_headers(token),
        json={"preferred_language": "hi"},
    )
    assert pref.status_code == 200
    assert pref.json()["preferences"]["preferred_language"] == "hi"


def test_login_lockout_and_refresh_reuse_detection(client: TestClient) -> None:
    _seed_master_and_admin()
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "intent": "citizen",
            "email": "user1@test.local",
            "username": "user_one",
            "password": "Password@123",
            "full_name": "User One",
        },
    )
    assert reg.status_code == 200

    # Refresh rotation + reuse detection
    first_rt = client.cookies.get("sahayak_rt")
    assert first_rt
    r1 = client.post("/api/v1/auth/refresh")
    assert r1.status_code == 200
    second_rt = client.cookies.get("sahayak_rt")
    assert second_rt and second_rt != first_rt

    # Replay old token -> reuse detection revokes all sessions
    client.cookies.set("sahayak_rt", first_rt)
    reuse = client.post("/api/v1/auth/refresh")
    assert reuse.status_code == 401
    assert reuse.json()["error"]["code"] == "AUTH_TOKEN_EXPIRED"

    # 5 failed logins -> AUTH_ACCOUNT_LOCKED
    for idx in range(5):
        bad_login = client.post(
            "/api/v1/auth/login",
            json={"identifier": "user_one", "password": "WrongPassword"},
        )
        assert bad_login.status_code == 401
        if idx == 4:
            assert bad_login.json()["error"]["code"] == "AUTH_ACCOUNT_LOCKED"


def test_admin_asha_creation_slip_and_doctor_approval(client: TestClient) -> None:
    fac_id, v_id, _ = _seed_master_and_admin()
    admin_tok = login_token(client, "admin_test", "Admin@12345")

    # Facilities & villages
    assert len(client.get("/api/v1/facilities", headers=auth_headers(admin_tok)).json()) == 1
    assert len(client.get("/api/v1/villages", headers=auth_headers(admin_tok)).json()) == 1

    # Admin creates ASHA -> slip + single-use PDF + forced password change
    asha_res = client.post(
        "/api/v1/admin/ashas",
        headers=auth_headers(admin_tok),
        json={
            "full_name": "Sunita Patil",
            "phone": "9876500011",
            "phc_facility_id": str(fac_id),
            "village_ids": [str(v_id)],
            "preferred_language": "kn",
        },
    )
    assert asha_res.status_code == 200
    slip = asha_res.json()
    assert slip["public_code"].startswith("AS-")
    temp_pw = slip["temporary_password"]

    pdf1 = client.get(slip["pdf_url"], headers=auth_headers(admin_tok))
    assert pdf1.status_code == 200
    assert pdf1.headers["content-type"] == "application/pdf"
    assert pdf1.content.startswith(b"%PDF")

    # Single-use slip cannot be downloaded twice
    pdf2 = client.get(slip["pdf_url"], headers=auth_headers(admin_tok))
    assert pdf2.status_code == 404

    # ASHA logs in with ASHA ID -> INVITED, must change password
    asha_login = client.post(
        "/api/v1/auth/login",
        json={"identifier": slip["public_code"], "password": temp_pw},
    )
    assert asha_login.status_code == 200
    asha_tok = asha_login.json()["access_token"]
    assert asha_login.json()["me"]["must_change_password"] is True

    # Blocked from ASHA clinical routes until password changed
    blocked = client.get("/api/v1/asha/today", headers=auth_headers(asha_tok))
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "AUTH_PASSWORD_CHANGE_REQUIRED"

    changed = client.post(
        "/api/v1/auth/change-password",
        headers=auth_headers(asha_tok),
        json={"current_password": temp_pw, "new_password": "NewAshaPassword@9"},
    )
    assert changed.status_code == 200
    assert changed.json()["me"]["status"] == "ACTIVE"
    assert changed.json()["me"]["must_change_password"] is False

    # Doctor registers & submits application -> admin approves
    doc_reg = client.post(
        "/api/v1/auth/register",
        json={
            "intent": "doctor",
            "email": "meera@test.local",
            "password": "Doctor@12345",
            "full_name": "Dr. Meera",
        },
    )
    doc_tok = doc_reg.json()["access_token"]
    doc_id = doc_reg.json()["me"]["id"]

    app_resp = client.post(
        "/api/v1/doctor/application",
        headers=auth_headers(doc_tok),
        json={
            "registration_number": "KMC-9911",
            "council": "KMC",
            "qualification": "MBBS",
            "specialization": "OBG",
            "years_experience": 5,
            "languages": ["kn", "en"],
            "practice_type": "GOVT",
            "facility_id": str(fac_id),
        },
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["verification_status"] == "PENDING"

    approved = client.post(
        f"/api/v1/admin/doctors/{doc_id}/approve",
        headers=auth_headers(admin_tok),
        json={"reason": "Verified on KMC portal"},
    )
    assert approved.status_code == 200
    assert approved.json()["verification_status"] == "APPROVED"
    assert approved.json()["public_code"].startswith("DR-")

    # Overview & Audit
    ov = client.get("/api/v1/admin/overview", headers=auth_headers(admin_tok))
    assert ov.status_code == 200
    assert ov.json()["approved_doctors"] == 1
    assert ov.json()["total_ashas"] == 1

    audit = client.get("/api/v1/admin/audit", headers=auth_headers(admin_tok))
    assert audit.status_code == 200
    assert len(audit.json()["items"]) >= 2
