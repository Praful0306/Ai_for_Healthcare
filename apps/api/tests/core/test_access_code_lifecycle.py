"""Access-code lifecycle tests with freezegun: 24h expiry, reuse, revoke, rate-limit."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.ids import generate_asha_id, generate_public_code
from app.core.security import hash_password
from app.db.session import system_session
from app.modules.auth.models import (
    AshaProfile,
    AshaVillage,
    DoctorProfile,
    User,
    UserPreference,
)
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient
from fastapi.testclient import TestClient
from freezegun import freeze_time
from tests.core.conftest import auth_headers, login_token


def test_access_code_lifecycle_with_freezegun(client: TestClient) -> None:
    t0 = datetime(2026, 12, 3, 10, 0, 0, tzinfo=UTC)
    with freeze_time(t0):
        with system_session() as db:
            fac = Facility(
                code="PHC-AC1", name="PHC AC", type="PHC", ownership="GOVT", district="Dharwad"
            )
            v1 = Village(code="V-AC1", name="Garag", district="Dharwad", state="Karnataka")
            db.add_all([fac, v1])
            db.flush()
            asha = User(
                role="asha",
                status="ACTIVE",
                public_code=generate_asha_id(),
                password_hash=hash_password("Pass@12345"),
                full_name="ASHA AC",
            )
            doc = User(
                role="doctor",
                status="ACTIVE",
                email="doc_ac@test.local",
                public_code=generate_public_code("DR"),
                password_hash=hash_password("Pass@12345"),
                full_name="Dr. AC",
            )
            db.add_all([asha, doc])
            db.flush()
            db.add(UserPreference(user_id=asha.id, preferred_language="en"))
            db.add(UserPreference(user_id=doc.id, preferred_language="en"))
            db.add(AshaProfile(user_id=asha.id, phc_facility_id=fac.id))
            db.add(AshaVillage(asha_user_id=asha.id, village_id=v1.id))
            db.add(
                DoctorProfile(
                    user_id=doc.id,
                    registration_number="KMC-AC1",
                    council="KMC",
                    qualification="MBBS",
                    specialization="Gen",
                    years_experience=4,
                    languages=["en"],
                    practice_type="GOVT",
                    facility_id=fac.id,
                    verification_status="APPROVED",
                )
            )
            patient = Patient(
                health_id=generate_public_code("SH"),
                full_name="Patient AC",
                age_years=35,
                sex="F",
                village_id=v1.id,
                assigned_asha_user_id=asha.id,
                registered_by=asha.id,
            )
            db.add(patient)
            db.flush()
            pid = str(patient.id)
            asha_code = asha.public_code or ""

        asha_tok = login_token(client, asha_code, "Pass@12345")
        doc_tok = login_token(client, "doc_ac@test.local", "Pass@12345")

        # 1. Generate code & verify revoke flow on a separate code
        c_rev = client.post(
            "/api/v1/access-codes",
            headers=auth_headers(asha_tok),
            json={"patient_id": pid},
        )
        assert c_rev.status_code == 200
        rev_id = c_rev.json()["id"]
        rev_code = c_rev.json()["code"]
        assert (
            client.post(
                f"/api/v1/access-codes/{rev_id}/revoke", headers=auth_headers(asha_tok)
            ).status_code
            == 200
        )
        redeem_rev = client.post(
            "/api/v1/doctor/access/redeem",
            headers=auth_headers(doc_tok),
            json={"code": rev_code},
        )
        assert redeem_rev.status_code == 400
        assert redeem_rev.json()["error"]["code"] == "ACCESS_CODE_INVALID"

        # 2. Generate active code -> redeem -> single-use check
        c1 = client.post(
            "/api/v1/access-codes",
            headers=auth_headers(asha_tok),
            json={"patient_id": pid},
        )
        assert c1.status_code == 200
        code_str = c1.json()["code"]

        # Redeem with hyphen stripped (format-tolerant)
        redeem = client.post(
            "/api/v1/doctor/access/redeem",
            headers=auth_headers(doc_tok),
            json={"code": code_str.replace("-", "").lower()},
        )
        assert redeem.status_code == 200
        grant_id = redeem.json()["id"]

        # Reuse fails
        reuse = client.post(
            "/api/v1/doctor/access/redeem",
            headers=auth_headers(doc_tok),
            json={"code": code_str},
        )
        assert reuse.status_code == 400
        assert reuse.json()["error"]["code"] == "ACCESS_CODE_INVALID"

    # 3. Access works at +23h 59m 59s
    with freeze_time(t0 + timedelta(hours=23, minutes=59, seconds=59)):
        doc_tok = login_token(client, "doc_ac@test.local", "Pass@12345")
        ok = client.get(f"/api/v1/patients/{pid}", headers=auth_headers(doc_tok))
        assert ok.status_code == 200

    # 4. Access expires at +24h 00m 01s -> 404
    with freeze_time(t0 + timedelta(hours=24, seconds=1)):
        doc_tok = login_token(client, "doc_ac@test.local", "Pass@12345")
        expired = client.get(f"/api/v1/patients/{pid}", headers=auth_headers(doc_tok))
        assert expired.status_code == 404

    # 5. Revoke active grant stops access immediately; 5 wrong redeems -> rate limited
    with freeze_time(t0 + timedelta(hours=2)):
        asha_tok = login_token(client, asha_code, "Pass@12345")
        doc_tok = login_token(client, "doc_ac@test.local", "Pass@12345")
        rev_g = client.post(
            f"/api/v1/patients/{pid}/grants/{grant_id}/revoke",
            headers=auth_headers(asha_tok),
        )
        assert rev_g.status_code == 200
        assert (
            client.get(f"/api/v1/patients/{pid}", headers=auth_headers(doc_tok)).status_code == 404
        )

        # We had 2 failed attempts (revoked + reuse) inside 1h; trigger 3 more -> 5 total, 6th 429
        for _ in range(3):
            r = client.post(
                "/api/v1/doctor/access/redeem",
                headers=auth_headers(doc_tok),
                json={"code": "ZZZZZZZZ"},
            )
            assert r.status_code == 400

        blocked = client.post(
            "/api/v1/doctor/access/redeem",
            headers=auth_headers(doc_tok),
            json={"code": "ZZZZZZZZ"},
        )
        assert blocked.status_code == 429
        assert blocked.json()["error"]["code"] == "ACCESS_CODE_RATE_LIMITED"
