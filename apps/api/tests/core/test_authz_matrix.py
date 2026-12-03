"""Authorization matrix tests: role gates, pending doctor block, out-of-scope 404."""

from __future__ import annotations

from datetime import timedelta
from uuid import uuid4

from app.core.ids import generate_asha_id, generate_public_code
from app.core.security import hash_password
from app.core.time import utcnow
from app.db.session import system_session
from app.modules.access.models import AccessGrant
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
from tests.core.conftest import auth_headers, login_token


def test_authz_matrix_role_gates_and_404_semantics(client: TestClient) -> None:
    with system_session() as db:
        fac = Facility(
            code="PHC-M1", name="PHC M", type="PHC", ownership="GOVT", district="Dharwad"
        )
        v1 = Village(code="V-M1", name="Garag", district="Dharwad", state="Karnataka")
        db.add_all([fac, v1])
        db.flush()

        cit = User(
            role="citizen",
            status="ACTIVE",
            email="cit_m@test.local",
            username="cit_m",
            password_hash=hash_password("Pass@12345"),
            full_name="Citizen M",
        )
        asha = User(
            role="asha",
            status="ACTIVE",
            public_code=generate_asha_id(),
            password_hash=hash_password("Pass@12345"),
            full_name="ASHA M",
        )
        pending_doc = User(
            role="doctor",
            status="ACTIVE",
            email="pdoc@test.local",
            password_hash=hash_password("Pass@12345"),
            full_name="Pending Doc",
        )
        approved_doc = User(
            role="doctor",
            status="ACTIVE",
            email="adoc@test.local",
            public_code=generate_public_code("DR"),
            password_hash=hash_password("Pass@12345"),
            full_name="Approved Doc",
        )
        db.add_all([cit, asha, pending_doc, approved_doc])
        db.flush()
        for u in (cit, asha, pending_doc, approved_doc):
            db.add(UserPreference(user_id=u.id, preferred_language="en"))
        db.add(AshaProfile(user_id=asha.id, phc_facility_id=fac.id))
        db.add(AshaVillage(asha_user_id=asha.id, village_id=v1.id))
        db.add(
            DoctorProfile(
                user_id=pending_doc.id,
                registration_number="KMC-P1",
                council="KMC",
                qualification="MBBS",
                specialization="Gen",
                years_experience=2,
                languages=["en"],
                practice_type="PRIVATE",
                facility_id=fac.id,
                verification_status="PENDING",
            )
        )
        db.add(
            DoctorProfile(
                user_id=approved_doc.id,
                registration_number="KMC-A1",
                council="KMC",
                qualification="MBBS",
                specialization="Gen",
                years_experience=5,
                languages=["en"],
                practice_type="GOVT",
                facility_id=fac.id,
                verification_status="APPROVED",
            )
        )
        patient = Patient(
            health_id=generate_public_code("SH"),
            full_name="Scoped Patient",
            age_years=40,
            sex="M",
            village_id=v1.id,
            assigned_asha_user_id=asha.id,
            registered_by=asha.id,
        )
        db.add(patient)
        db.flush()

        # Expired grant for approved_doc
        now = utcnow()
        db.add(
            AccessGrant(
                patient_id=patient.id,
                doctor_user_id=approved_doc.id,
                via="CODE",
                starts_at=now - timedelta(hours=48),
                expires_at=now - timedelta(hours=1),
            )
        )
        db.flush()
        pid = patient.id
        asha_code = asha.public_code or ""

    cit_tok = login_token(client, "cit_m@test.local", "Pass@12345")
    asha_tok = login_token(client, asha_code, "Pass@12345")
    pdoc_tok = login_token(client, "pdoc@test.local", "Pass@12345")
    adoc_tok = login_token(client, "adoc@test.local", "Pass@12345")

    # Citizen -> 403 on all /asha, /doctor, /admin routes
    for method, path in [
        ("GET", "/api/v1/asha/patients"),
        ("GET", "/api/v1/asha/today"),
        ("GET", "/api/v1/asha/referrals"),
        ("GET", "/api/v1/doctor/dashboard"),
        ("GET", "/api/v1/doctor/referrals"),
        ("GET", "/api/v1/doctor/grants"),
        ("GET", "/api/v1/doctor/review-queue"),
        ("GET", "/api/v1/doctor/ashas"),
        ("GET", "/api/v1/admin/overview"),
        ("GET", "/api/v1/admin/doctors"),
        ("GET", "/api/v1/admin/ashas"),
        ("GET", "/api/v1/admin/audit"),
    ]:
        r = client.request(method, path, headers=auth_headers(cit_tok))
        assert r.status_code == 403, f"Expected 403 for citizen on {path}, got {r.status_code}"

    # ASHA -> 403 on doctor and admin routes
    for path in ["/api/v1/doctor/dashboard", "/api/v1/admin/overview"]:
        assert client.get(path, headers=auth_headers(asha_tok)).status_code == 403

    # PENDING doctor -> 403 DOCTOR_NOT_VERIFIED on clinical doctor routes
    for method, path, body in [
        ("GET", "/api/v1/doctor/dashboard", None),
        ("GET", "/api/v1/doctor/referrals", None),
        ("POST", "/api/v1/doctor/access/redeem", {"code": "ABCD1234"}),
        ("GET", f"/api/v1/patients/{pid}", None),
    ]:
        r = client.request(method, path, headers=auth_headers(pdoc_tok), json=body)
        assert r.status_code == 403
        assert r.json()["error"]["code"] == "DOCTOR_NOT_VERIFIED"

    # PENDING doctor CAN read own application
    assert (
        client.get("/api/v1/doctor/application", headers=auth_headers(pdoc_tok)).status_code == 200
    )

    # Approved doctor with EXPIRED grant -> 404 (not 403)
    assert client.get(f"/api/v1/patients/{pid}", headers=auth_headers(adoc_tok)).status_code == 404
    assert (
        client.get(f"/api/v1/patients/{pid}/summary", headers=auth_headers(adoc_tok)).status_code
        == 404
    )
    assert (
        client.get(f"/api/v1/patients/{uuid4()}", headers=auth_headers(adoc_tok)).status_code == 404
    )
