"""Recursive leak-prevention test suite across all GET endpoints and actors."""

from __future__ import annotations

from typing import Any

from app.core.ids import generate_asha_id, generate_public_code
from app.core.security import hash_password
from app.core.time import today_ist, utcnow
from app.db.session import system_session
from app.modules.auth.models import (
    AshaProfile,
    AshaVillage,
    DoctorProfile,
    User,
    UserPreference,
)
from app.modules.consultations.models import Consultation
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral, ReferralPacket
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token


def _collect_strings(obj: Any) -> list[str]:
    """Recursively collect all stringified leaf values from JSON."""
    out: list[str] = []
    if isinstance(obj, dict):
        for v in obj.values():
            out.extend(_collect_strings(v))
    elif isinstance(obj, list):
        for item in obj:
            out.extend(_collect_strings(item))
    elif obj is not None:
        out.append(str(obj))
    return out


def _assert_no_leak(payload: Any, forbidden: dict[str, str], label: str) -> None:
    text_blob = "\n".join(_collect_strings(payload))
    for key, secret_val in forbidden.items():
        if secret_val:
            assert secret_val not in text_blob, f"LEAK [{label}]: found {key}={secret_val}"


def test_leak_suite_across_all_actors_and_get_routes(client: TestClient) -> None:
    with system_session() as db:
        f1 = Facility(code="F-L1", name="PHC One", type="PHC", ownership="GOVT", district="Dharwad")
        f2 = Facility(code="F-L2", name="PHC Two", type="PHC", ownership="GOVT", district="Dharwad")
        v1 = Village(code="V-L1", name="Garag", district="Dharwad", state="Karnataka")
        v2 = Village(code="V-L2", name="Mugad", district="Dharwad", state="Karnataka")
        db.add_all([f1, f2, v1, v2])
        db.flush()

        def mk_user(role: str, email: str | None, name: str, pub: str | None = None) -> User:
            u = User(
                role=role,
                status="ACTIVE",
                email=email,
                username=name.lower().replace(" ", "_").replace(".", ""),
                public_code=pub,
                password_hash=hash_password("Pass@12345"),
                full_name=name,
            )
            db.add(u)
            db.flush()
            db.add(UserPreference(user_id=u.id, preferred_language="en"))
            return u

        asha1 = mk_user("asha", None, "Asha Alpha", generate_asha_id())
        asha2 = mk_user("asha", None, "Asha Beta", generate_asha_id())
        doc1 = mk_user("doctor", "doc1_l@test.local", "Dr Alpha", generate_public_code("DR"))
        doc2 = mk_user("doctor", "doc2_l@test.local", "Dr Beta", generate_public_code("DR"))
        cit1 = mk_user("citizen", "cit1_l@test.local", "Citizen Alpha")
        cit2 = mk_user("citizen", "cit2_l@test.local", "Citizen Beta")
        admin = mk_user("admin", "admin_l@test.local", "Admin Leak", generate_public_code("AD"))

        db.add(AshaProfile(user_id=asha1.id, phc_facility_id=f1.id))
        db.add(AshaProfile(user_id=asha2.id, phc_facility_id=f2.id))
        db.add(AshaVillage(asha_user_id=asha1.id, village_id=v1.id))
        db.add(AshaVillage(asha_user_id=asha2.id, village_id=v2.id))
        db.add(
            DoctorProfile(
                user_id=doc1.id,
                registration_number="KMC-L1",
                council="KMC",
                qualification="MBBS",
                specialization="Gen",
                years_experience=5,
                languages=["en"],
                practice_type="GOVT",
                facility_id=f1.id,
                verification_status="APPROVED",
            )
        )
        db.add(
            DoctorProfile(
                user_id=doc2.id,
                registration_number="KMC-L2",
                council="KMC",
                qualification="MBBS",
                specialization="Gen",
                years_experience=5,
                languages=["en"],
                practice_type="GOVT",
                facility_id=f2.id,
                verification_status="APPROVED",
            )
        )

        p1 = Patient(
            health_id=generate_public_code("SH"),
            owner_user_id=cit1.id,
            full_name="UniquePatientAlpha991",
            age_years=31,
            sex="F",
            phone="+919111111111",
            village_id=v1.id,
            assigned_asha_user_id=asha1.id,
            registered_by=asha1.id,
        )
        p2 = Patient(
            health_id=generate_public_code("SH"),
            owner_user_id=cit2.id,
            full_name="UniquePatientBeta882",
            age_years=44,
            sex="M",
            phone="+919222222222",
            village_id=v2.id,
            assigned_asha_user_id=asha2.id,
            registered_by=asha2.id,
        )
        db.add_all([p1, p2])
        db.flush()

        now = utcnow()
        for pat, asha, doc, fac in [(p1, asha1, doc1, f1), (p2, asha2, doc2, f2)]:
            enc = Encounter(
                patient_id=pat.id,
                type="ASHA_HOME_VISIT",
                performed_by_user_id=asha.id,
                occurred_at=now,
            )
            db.add(enc)
            db.flush()
            db.add(
                Observation(
                    patient_id=pat.id,
                    encounter_id=enc.id,
                    code="bp_systolic",
                    value_num=120.0,
                    unit="mmHg",
                    observed_at=now,
                    recorded_by_user_id=asha.id,
                )
            )
            tri = TriageAssessment(
                patient_id=pat.id,
                encounter_id=enc.id,
                inputs_snapshot={},
                rules_version="2026.12.0",
                risk="LOW",
                advice_key="low",
                advice_text="Rest",
                refer=False,
                recommended_urgency="ROUTINE",
                disclaimer="Decision support",
                review_status="NOT_REQUIRED",
            )
            db.add(tri)
            db.add(
                Consultation(
                    patient_id=pat.id,
                    doctor_user_id=doc.id,
                    subjective="S",
                    objective="O",
                    assessment="A",
                    plan="P",
                    diagnosis_text=f"Dx {pat.full_name}",
                    follow_up_date=today_ist(),
                    prescription=[],
                    signed_at=now,
                )
            )
            ref = Referral(
                patient_id=pat.id,
                from_user_id=asha.id,
                to_facility_id=fac.id,
                to_doctor_id=doc.id,
                urgency="ROUTINE",
                reason_category="OTHER",
                reason_text=f"Check {pat.full_name}",
                status="CREATED",
            )
            db.add(ref)
            db.flush()
            db.add(
                ReferralPacket(referral_id=ref.id, patient_id=pat.id, content={"p": pat.full_name})
            )
        db.flush()

        p1_info = {
            "id": str(p1.id),
            "hid": p1.health_id,
            "name": p1.full_name,
            "phone": "9111111111",
        }
        p2_info = {
            "id": str(p2.id),
            "hid": p2.health_id,
            "name": p2.full_name,
            "phone": "9222222222",
        }
        r1_id = str(db.query(Referral.id).filter(Referral.patient_id == p1.id).scalar())
        r2_id = str(db.query(Referral.id).filter(Referral.patient_id == p2.id).scalar())
        codes = {
            "cit1": cit1.email or "",
            "cit2": cit2.email or "",
            "asha1": asha1.public_code or "",
            "asha2": asha2.public_code or "",
            "doc1": doc1.email or "",
            "doc2": doc2.email or "",
            "admin": admin.email or "",
        }

    tokens = {k: login_token(client, ident, "Pass@12345") for k, ident in codes.items()}

    def check_actor(
        actor_key: str, forbidden: dict[str, str], target_pid: str, target_rid: str
    ) -> None:
        hdrs = auth_headers(tokens[actor_key])
        paths = [
            "/api/v1/auth/me",
            "/api/v1/me/patients",
            "/api/v1/asha/patients",
            "/api/v1/asha/today",
            "/api/v1/asha/referrals",
            "/api/v1/doctor/dashboard",
            "/api/v1/doctor/referrals",
            "/api/v1/doctor/grants",
            "/api/v1/doctor/review-queue",
            "/api/v1/doctor/ashas",
            "/api/v1/admin/overview",
            "/api/v1/admin/doctors",
            "/api/v1/admin/ashas",
            "/api/v1/admin/audit",
            "/api/v1/tasks",
            "/api/v1/notifications",
            f"/api/v1/patients/{target_pid}",
            f"/api/v1/patients/{target_pid}/summary",
            f"/api/v1/patients/{target_pid}/observations",
            f"/api/v1/patients/{target_pid}/encounters",
            f"/api/v1/patients/{target_pid}/consultations",
            f"/api/v1/patients/{target_pid}/access-codes",
            f"/api/v1/patients/{target_pid}/access-log",
            f"/api/v1/referrals/{target_rid}",
            f"/api/v1/referrals/{target_rid}/packet",
        ]
        for path in paths:
            resp = client.get(path, headers=hdrs)
            _assert_no_leak(resp.json(), forbidden, f"{actor_key}:{path}")

    # Scope 1 actors must never see p2; Scope 2 actors must never see p1; Admin sees neither patient
    check_actor("cit1", p2_info, p2_info["id"], r2_id)
    check_actor("asha1", p2_info, p2_info["id"], r2_id)
    check_actor("doc1", p2_info, p2_info["id"], r2_id)

    check_actor("cit2", p1_info, p1_info["id"], r1_id)
    check_actor("asha2", p1_info, p1_info["id"], r1_id)
    check_actor("doc2", p1_info, p1_info["id"], r1_id)

    check_actor("admin", p1_info, p1_info["id"], r1_id)
    check_actor("admin", p2_info, p2_info["id"], r2_id)
