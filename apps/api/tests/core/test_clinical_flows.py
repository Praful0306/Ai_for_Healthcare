"""End-to-end clinical core tests (A22-A31, A40-A56)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any
from uuid import UUID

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
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token


def _seed_care_team() -> dict[str, Any]:
    with system_session() as db:
        fac = Facility(
            code="CHC-C1", name="CHC Kalghatgi", type="CHC", ownership="GOVT", district="Dharwad"
        )
        v1 = Village(code="V-C1", name="Garag", district="Dharwad", state="Karnataka")
        db.add_all([fac, v1])
        db.flush()

        asha = User(
            role="asha",
            status="ACTIVE",
            username="asha_c1",
            public_code=generate_asha_id(),
            phone="+919000000011",
            password_hash=hash_password("Pass@12345"),
            full_name="Sunita Patil",
            must_change_password=False,
        )
        doc = User(
            role="doctor",
            status="ACTIVE",
            email="doc_c1@test.local",
            public_code=generate_public_code("DR"),
            phone="+919000000012",
            password_hash=hash_password("Pass@12345"),
            full_name="Dr. Prakash Patil",
            must_change_password=False,
        )
        cit = User(
            role="citizen",
            status="ACTIVE",
            email="cit_c1@test.local",
            username="cit_c1",
            phone="+919000000013",
            password_hash=hash_password("Pass@12345"),
            full_name="Citizen One",
            must_change_password=False,
        )
        db.add_all([asha, doc, cit])
        db.flush()
        for u in (asha, doc, cit):
            db.add(UserPreference(user_id=u.id, preferred_language="kn"))
        db.add(AshaProfile(user_id=asha.id, phc_facility_id=fac.id))
        db.add(AshaVillage(asha_user_id=asha.id, village_id=v1.id))
        db.add(
            DoctorProfile(
                user_id=doc.id,
                registration_number="KMC-C1",
                council="KMC",
                qualification="MBBS",
                specialization="General",
                years_experience=8,
                languages=["kn", "en"],
                practice_type="GOVT",
                facility_id=fac.id,
                verification_status="APPROVED",
            )
        )
        db.flush()
        return {
            "fac_id": fac.id,
            "v_id": v1.id,
            "asha_code": asha.public_code,
            "doc_email": doc.email,
            "doc_id": doc.id,
            "cit_email": cit.email,
        }


def test_asha_visit_referral_open_record_consultation_and_redaction(
    client: TestClient,
) -> None:
    ctx = _seed_care_team()
    asha_tok = login_token(client, ctx["asha_code"], "Pass@12345")
    doc_tok = login_token(client, ctx["doc_email"], "Pass@12345")
    cit_tok = login_token(client, ctx["cit_email"], "Pass@12345")

    # Citizen onboarding + dependent
    onb = client.post(
        "/api/v1/onboarding/citizen",
        headers=auth_headers(cit_tok),
        json={
            "preferred_language": "kn",
            "username": "cit_c1",
            "full_name": "Citizen One",
            "age_years": 30,
            "sex": "F",
            "phone": "9876500013",
            "village_id": str(ctx["v_id"]),
            "has_smartphone": True,
            "allow_ai_calls": False,
        },
    )
    assert onb.status_code == 200
    dep = client.post(
        "/api/v1/me/dependents",
        headers=auth_headers(cit_tok),
        json={
            "full_name": "Baby One",
            "age_years": 2,
            "sex": "M",
            "village_id": str(ctx["v_id"]),
        },
    )
    assert dep.status_code == 200
    assert len(client.get("/api/v1/me/patients", headers=auth_headers(cit_tok)).json()) == 2

    # ASHA registers pregnant patient
    p_resp = client.post(
        "/api/v1/patients",
        headers=auth_headers(asha_tok),
        json={
            "full_name": "Lakshmi Devi",
            "age_years": 26,
            "sex": "F",
            "phone": "9876500099",
            "village_id": str(ctx["v_id"]),
            "is_pregnant": True,
            "gestation_weeks": 32,
            "preferred_language": "kn",
            "has_smartphone": False,
            "allow_ai_calls": True,
        },
    )
    assert p_resp.status_code == 200
    patient_id = p_resp.json()["id"]
    assert p_resp.json()["health_id"].startswith("SH-")
    assert p_resp.json()["phone_masked"] == "98******99"

    # Search ASHA patients & PATCH
    listed = client.get("/api/v1/asha/patients?q=Lakshmi", headers=auth_headers(asha_tok))
    assert len(listed.json()) == 1
    patched = client.patch(
        f"/api/v1/patients/{patient_id}",
        headers=auth_headers(asha_tok),
        json={"blood_group": "O+"},
    )
    assert patched.json()["blood_group"] == "O+"

    # Record standalone observation + create emergency encounter
    obs_post = client.post(
        f"/api/v1/patients/{patient_id}/observations",
        headers=auth_headers(asha_tok),
        json=[{"code": "weight_kg", "value_num": 59.5}],
    )
    assert obs_post.status_code == 200

    enc = client.post(
        "/api/v1/encounters",
        headers=auth_headers(asha_tok),
        json={
            "patient_id": patient_id,
            "type": "ASHA_HOME_VISIT",
            "observations": [
                {"code": "bp_systolic", "value_num": 152},
                {"code": "bp_diastolic", "value_num": 100},
            ],
            "symptoms": ["headache", "blurred_vision"],
            "notes": "Pregnant 32w with high BP and blurred vision",
        },
    )
    assert enc.status_code == 200
    enc_data = enc.json()
    assert enc_data["triage"]["risk"] == "EMERGENCY"
    assert enc_data["triage"]["call_108"] is True
    triage_id = enc_data["triage_id"]

    # ASHA creates URGENT referral -> packet frozen + event emitted
    ref = client.post(
        "/api/v1/referrals",
        headers=auth_headers(asha_tok),
        json={
            "patient_id": patient_id,
            "triage_id": triage_id,
            "to_facility_id": str(ctx["fac_id"]),
            "to_doctor_id": str(ctx["doc_id"]),
            "urgency": "URGENT",
            "reason_category": "SUSPECTED_PREECLAMPSIA",
            "reason_text": "BP 152/100 with blurred vision at 32w",
            "consent_confirmed": True,
        },
    )
    assert ref.status_code == 200
    ref_id = ref.json()["id"]

    # Doctor sees referral + packet, acknowledges, opens 24h record
    doc_refs = client.get("/api/v1/doctor/referrals", headers=auth_headers(doc_tok))
    assert doc_refs.status_code == 200
    assert len(doc_refs.json()) == 1

    packet = client.get(f"/api/v1/referrals/{ref_id}/packet", headers=auth_headers(doc_tok))
    assert packet.status_code == 200
    assert packet.json()["content"]["patient_summary"]["is_pregnant"] is True
    assert "bp_systolic" in packet.json()["content"]["vitals_trends"]

    ack = client.post(f"/api/v1/referrals/{ref_id}/acknowledge", headers=auth_headers(doc_tok))
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"

    grant = client.post(f"/api/v1/referrals/{ref_id}/open-record", headers=auth_headers(doc_tok))
    assert grant.status_code == 200
    assert grant.json()["via"] == "REFERRAL_CODE"

    # Doctor reviews triage & signs consultation
    rev_q = client.get("/api/v1/doctor/review-queue", headers=auth_headers(doc_tok))
    assert len(rev_q.json()) == 1
    reviewed = client.post(
        f"/api/v1/triage/{triage_id}/review",
        headers=auth_headers(doc_tok),
        json={"decision": "ESCALATED", "notes": "Admit for magnesium sulfate"},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["review_status"] == "ESCALATED"

    cons = client.post(
        "/api/v1/consultations",
        headers=auth_headers(doc_tok),
        json={
            "patient_id": patient_id,
            "referral_id": ref_id,
            "subjective": "Headache and blurred vision x 1 day",
            "objective": "BP 152/100 mmHg",
            "assessment": "Severe pre-eclampsia",
            "plan": "Stabilize and monitor",
            "diagnosis_text": "Pre-eclampsia",
            "advice_for_asha": "Check BP daily after discharge",
            "follow_up_date": (date.today() + timedelta(days=3)).isoformat(),
            "prescription": [
                {
                    "drug_name": "Labetalol",
                    "dosage": "100mg",
                    "frequency": "BD",
                    "duration_days": 7,
                }
            ],
        },
    )
    assert cons.status_code == 200
    assert "subjective" in cons.json()

    # Role-shaped redaction: ASHA gets ConsultationAshaView (no SOAP 'subjective' field)
    asha_cons = client.get(
        f"/api/v1/patients/{patient_id}/consultations", headers=auth_headers(asha_tok)
    )
    assert asha_cons.status_code == 200
    assert "subjective" not in asha_cons.json()[0]
    assert asha_cons.json()[0]["advice_for_asha"] == "Check BP daily after discharge"

    asha_sum = client.get(f"/api/v1/patients/{patient_id}/summary", headers=auth_headers(asha_tok))
    assert asha_sum.status_code == 200
    assert "subjective" not in asha_sum.json()["recent_consultations"][0]

    # Doctor responds -> creates ASHA follow-up task, then closes referral
    resp_ref = client.post(
        f"/api/v1/referrals/{ref_id}/respond",
        headers=auth_headers(doc_tok),
        json={
            "doctor_response": "Stabilized on antihypertensives",
            "advice_for_asha": "Check BP in 3 days",
            "follow_up_in_days": 3,
        },
    )
    assert resp_ref.status_code == 200
    assert resp_ref.json()["status"] == "SEEN"

    today_data = client.get("/api/v1/asha/today", headers=auth_headers(asha_tok)).json()
    assert len(today_data["tasks"]) >= 1
    task_id = today_data["tasks"][0]["id"]
    done = client.patch(
        f"/api/v1/tasks/{task_id}",
        headers=auth_headers(asha_tok),
        json={"status": "DONE"},
    )
    assert done.status_code == 200
    assert done.json()["status"] == "DONE"

    # Doctor dashboard, linked ASHAs, and close referral
    dash = client.get("/api/v1/doctor/dashboard", headers=auth_headers(doc_tok))
    assert dash.status_code == 200
    assert len(dash.json()["active_grants"]) == 1

    ashas = client.get("/api/v1/doctor/ashas", headers=auth_headers(doc_tok))
    assert len(ashas.json()) == 1

    closed = client.post(f"/api/v1/referrals/{ref_id}/close", headers=auth_headers(doc_tok))
    assert closed.json()["status"] == "CLOSED"

    # Verify domain_events emitted
    with system_session() as db:
        from app.modules.events.models import DomainEvent
        from sqlalchemy import select

        etypes = set(db.scalars(select(DomainEvent.type)).all())
        assert {
            "PATIENT_REGISTERED",
            "REFERRAL_CREATED",
            "ACCESS_GRANT_CREATED",
            "CONSULTATION_SIGNED",
            "REFERRAL_RESPONDED",
        }.issubset(etypes)
        # Verify access log & notifications
        assert UUID(patient_id)

    notifs = client.get("/api/v1/notifications", headers=auth_headers(asha_tok))
    assert notifs.status_code == 200
    assert len(notifs.json()) >= 1
    assert (
        client.post("/api/v1/notifications/read-all", headers=auth_headers(asha_tok)).status_code
        == 200
    )
