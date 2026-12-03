"""Appointments module tests:
availability, IST slots, booking, 409 SLOT_TAKEN, cancel/reschedule.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.ids import new_uuid
from app.core.security import hash_password
from app.core.time import IST
from app.db.session import system_session
from app.modules.auth.models import DoctorProfile, User, UserPreference
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token


def _seed_doctor_and_citizen() -> tuple[str, str]:
    with system_session() as db:
        fac = Facility(
            id=new_uuid(),
            code="FAC-APT",
            name="CHC Kalghatgi",
            type="CHC",
            ownership="GOVT",
            district="Dharwad",
        )
        vil = Village(
            id=new_uuid(),
            code="VIL-APT",
            name="Garag",
            district="Dharwad",
            state="Karnataka",
        )
        doc_id = new_uuid()
        cit_id = new_uuid()
        pat_id = new_uuid()
        db.add_all([fac, vil])
        db.flush()

        doc = User(
            id=doc_id,
            role="doctor",
            status="ACTIVE",
            email="doc_apt@test.local",
            password_hash=hash_password("Pass@12345"),
            full_name="Dr. Apt",
            public_code="DR-APT1-0001",
        )
        cit = User(
            id=cit_id,
            role="citizen",
            status="ACTIVE",
            email="cit_apt@test.local",
            password_hash=hash_password("Pass@12345"),
            full_name="Citizen Apt",
        )
        db.add_all([doc, cit])
        db.flush()
        db.add(UserPreference(user_id=doc_id, preferred_language="en"))
        db.add(UserPreference(user_id=cit_id, preferred_language="en"))
        db.add(
            DoctorProfile(
                user_id=doc_id,
                registration_number="KMC-APT-1",
                council="KMC",
                qualification="MBBS",
                specialization="General Medicine",
                years_experience=6,
                languages=["en", "kn"],
                practice_type="GOVT",
                facility_id=fac.id,
                verification_status="APPROVED",
            )
        )
        db.add(
            Patient(
                id=pat_id,
                health_id="SH-APT1-0001",
                owner_user_id=cit_id,
                village_id=vil.id,
                full_name="Citizen Apt",
                age_years=30,
                sex="F",
                registered_by=cit_id,
            )
        )
        return str(doc_id), str(pat_id)


def test_availability_slots_booking_race_and_cancel_reschedule(client: TestClient) -> None:
    doc_id, pat_id = _seed_doctor_and_citizen()
    doc_tok = login_token(client, "doc_apt@test.local", "Pass@12345")
    cit_tok = login_token(client, "cit_apt@test.local", "Pass@12345")

    # Configure availability for all 7 days
    rules = [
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
    put_res = client.put(
        "/api/v1/doctor/availability",
        headers=auth_headers(doc_tok),
        json={"rules": rules},
    )
    assert put_res.status_code == 200, put_res.text

    # Query tomorrow's slots in IST
    tomorrow = (datetime.now(UTC).astimezone(IST) + timedelta(days=1)).date().isoformat()
    slots_res = client.get(
        f"/api/v1/doctors/{doc_id}/slots?date={tomorrow}",
        headers=auth_headers(cit_tok),
    )
    assert slots_res.status_code == 200, slots_res.text
    slots = slots_res.json()
    assert len(slots) >= 4

    first_slot = slots[0]["slot_start"]
    second_slot = slots[1]["slot_start"]

    # Book first slot
    b1 = client.post(
        "/api/v1/appointments",
        headers=auth_headers(cit_tok),
        json={
            "patient_id": pat_id,
            "doctor_user_id": doc_id,
            "slot_start": first_slot,
            "mode": "IN_PERSON",
            "reason": "ANC checkup",
        },
    )
    assert b1.status_code == 200, b1.text
    appt_id = b1.json()["id"]

    # Double-booking same slot fails with 409 SLOT_TAKEN
    b2 = client.post(
        "/api/v1/appointments",
        headers=auth_headers(cit_tok),
        json={
            "patient_id": pat_id,
            "doctor_user_id": doc_id,
            "slot_start": first_slot,
            "mode": "IN_PERSON",
        },
    )
    assert b2.status_code == 409
    assert b2.json()["error"]["code"] == "SLOT_TAKEN"

    # Reschedule to second slot
    resched = client.post(
        f"/api/v1/appointments/{appt_id}/reschedule",
        headers=auth_headers(cit_tok),
        json={"new_slot_start": second_slot, "reason": "Morning conflict"},
    )
    assert resched.status_code == 200, resched.text
    assert resched.json()["status"] == "BOOKED"

    # Cancel appointment
    cancel = client.post(
        f"/api/v1/appointments/{appt_id}/cancel",
        headers=auth_headers(cit_tok),
        json={"reason": "Resolved"},
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "CANCELLED"
