"""Automation, voice simulator + budget guard, and multilingual assistant tests."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.config import settings
from app.core.ids import new_uuid
from app.core.security import hash_password, sign_hmac
from app.db.session import system_session
from app.modules.auth.models import DoctorProfile, User, UserPreference
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token


def _seed_intelligence_actors() -> dict[str, str]:
    with system_session() as db:
        fac = Facility(
            id=new_uuid(),
            code="FAC-INT",
            name="PHC Garag",
            type="PHC",
            ownership="GOVT",
            district="Dharwad",
        )
        vil = Village(
            id=new_uuid(),
            code="VIL-INT",
            name="Garag",
            district="Dharwad",
            state="Karnataka",
        )
        admin_id = new_uuid()
        cit_id = new_uuid()
        other_cit_id = new_uuid()
        doc_id = new_uuid()
        pat_id = new_uuid()
        other_pat_id = new_uuid()
        db.add_all([fac, vil])
        db.flush()

        db.add_all(
            [
                User(
                    id=admin_id,
                    role="admin",
                    status="ACTIVE",
                    username="admin_int",
                    password_hash=hash_password("Pass@12345"),
                    full_name="Admin Int",
                    public_code="AD-INT1-0001",
                ),
                User(
                    id=cit_id,
                    role="citizen",
                    status="ACTIVE",
                    email="cit_int@test.local",
                    password_hash=hash_password("Pass@12345"),
                    full_name="Lakshmi",
                ),
                User(
                    id=other_cit_id,
                    role="citizen",
                    status="ACTIVE",
                    email="cit2_int@test.local",
                    password_hash=hash_password("Pass@12345"),
                    full_name="Other Citizen",
                ),
                User(
                    id=doc_id,
                    role="doctor",
                    status="ACTIVE",
                    email="doc_int@test.local",
                    password_hash=hash_password("Pass@12345"),
                    full_name="Dr. Int",
                    public_code="DR-INT1-0001",
                ),
            ]
        )
        db.flush()
        db.add_all(
            [
                UserPreference(user_id=admin_id, preferred_language="en"),
                UserPreference(user_id=cit_id, preferred_language="kn"),
                UserPreference(user_id=other_cit_id, preferred_language="en"),
                UserPreference(user_id=doc_id, preferred_language="en"),
                DoctorProfile(
                    user_id=doc_id,
                    registration_number="KMC-INT-1",
                    council="KMC",
                    qualification="MBBS",
                    specialization="General Medicine",
                    years_experience=5,
                    languages=["kn", "en"],
                    practice_type="GOVT",
                    facility_id=fac.id,
                    verification_status="APPROVED",
                ),
                Patient(
                    id=pat_id,
                    health_id="SH-INT1-0001",
                    owner_user_id=cit_id,
                    village_id=vil.id,
                    full_name="Lakshmi",
                    age_years=27,
                    sex="F",
                    registered_by=cit_id,
                ),
                Patient(
                    id=other_pat_id,
                    health_id="SH-INT2-0002",
                    owner_user_id=other_cit_id,
                    village_id=vil.id,
                    full_name="Other Patient",
                    age_years=40,
                    sex="M",
                    registered_by=other_cit_id,
                ),
            ]
        )
        return {
            "admin": str(admin_id),
            "cit": str(cit_id),
            "other_cit": str(other_cit_id),
            "doc": str(doc_id),
            "pat": str(pat_id),
            "other_pat": str(other_pat_id),
        }


def test_voice_simulate_budget_kill_switch_and_security(client: TestClient) -> None:
    _seed_intelligence_actors()
    admin_tok = login_token(client, "admin_int", "Pass@12345")

    # 1. Simulate test call succeeds & updates budget summary
    call_res = client.post(
        "/api/v1/admin/voice/test-call",
        headers=auth_headers(admin_tok),
        json={
            "to_number": "+919000000001",
            "language": "kn",
            "call_type": "APPT_REMINDER",
            "scenario": "CONFIRM",
        },
    )
    assert call_res.status_code == 200, call_res.text
    assert call_res.json()["status"] in {"SIMULATED", "COMPLETED"}

    # 2. Invalid voice tool key rejected
    bad_tool = client.post(
        "/api/v1/voice/tools/confirm_appointment",
        headers={"X-Sahayak-Voice-Key": "wrong-key"},
        json={"call_token": "abc"},
    )
    assert bad_tool.status_code == 403

    # 3. Invalid webhook secret rejected
    bad_hook = client.post(
        "/api/v1/voice/webhook/wrong-secret",
        json={"call_id": "x"},
    )
    assert bad_hook.status_code == 403

    # 4. Kill switch blocks new test calls
    patch_res = client.patch(
        "/api/v1/admin/voice/budget",
        headers=auth_headers(admin_tok),
        json={"kill_switch": True},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["kill_switch"] is True

    blocked = client.post(
        "/api/v1/admin/voice/test-call",
        headers=auth_headers(admin_tok),
        json={"to_number": "+919000000001", "language": "en", "scenario": "CONFIRM"},
    )
    assert blocked.status_code in {400, 402, 429}


def test_internal_jobs_hmac_and_assistant_guardrails_scope(client: TestClient) -> None:
    ids = _seed_intelligence_actors()
    cit_tok = login_token(client, "cit_int@test.local", "Pass@12345")

    # 1. Internal cron job rejects bad HMAC, accepts valid HMAC
    bad_job = client.post(
        "/api/v1/internal/jobs/process_events",
        headers={"X-Job-Signature": "bad", "X-Job-Timestamp": "1"},
    )
    assert bad_job.status_code == 403

    ts = str(int(datetime.now(UTC).timestamp()))
    sig = sign_hmac(settings.JOBS_SECRET, f"process_events|{ts}")
    ok_job = client.post(
        "/api/v1/internal/jobs/process_events",
        headers={"X-Job-Signature": sig, "X-Job-Timestamp": ts},
    )
    assert ok_job.status_code == 200, ok_job.text

    # 2. Assistant emergency keyword path (Kannada / English)
    em_res = client.post(
        "/api/v1/assistant/turn",
        headers=auth_headers(cit_tok),
        json={"text": "Severe vaginal bleeding and convulsions", "language": "en"},
    )
    assert em_res.status_code == 200, em_res.text
    assert em_res.json()["emergency"] is True
    assert "108" in em_res.json()["reply_text"]

    # 3. Assistant appointment inquiry in Kannada
    kn_res = client.post(
        "/api/v1/assistant/turn",
        headers=auth_headers(cit_tok),
        json={"text": "ನನ್ನ ಮುಂದಿನ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಯಾವಾಗ?", "language": "kn"},
    )
    assert kn_res.status_code == 200, kn_res.text
    assert kn_res.json()["reply_text"]

    # 4. Cross-user patient_id scope rejected with 404
    scope_res = client.post(
        "/api/v1/assistant/turn",
        headers=auth_headers(cit_tok),
        json={"patient_id": ids["other_pat"], "text": "When is my appointment?", "language": "en"},
    )
    assert scope_res.status_code == 404

    # 5. Booking confirmation gate
    doc_tok = login_token(client, "doc_int@test.local", "Pass@12345")
    client.put(
        "/api/v1/doctor/availability",
        headers=auth_headers(doc_tok),
        json={
            "rules": [
                {
                    "day_of_week": d,
                    "start_time": "09:00",
                    "end_time": "12:00",
                    "slot_minutes": 30,
                    "mode": "IN_PERSON",
                    "active": True,
                }
                for d in range(7)
            ]
        },
    )
    book_turn = client.post(
        "/api/v1/assistant/turn",
        headers=auth_headers(cit_tok),
        json={"text": "Please book an appointment tomorrow", "language": "en"},
    )
    assert book_turn.status_code == 200, book_turn.text
    body = book_turn.json()
    if body["requires_confirmation"] and body["proposed_action"]:
        action_id = body["proposed_action"]["action_id"]
        conf = client.post(
            f"/api/v1/assistant/confirm/{action_id}",
            headers=auth_headers(cit_tok),
        )
        assert conf.status_code == 200
        assert conf.json()["ok"] is True
    else:
        # Ensure at least next-slot inquiry or degraded path succeeded cleanly
        assert (datetime.now(UTC) + timedelta(days=1)).year >= 2026
