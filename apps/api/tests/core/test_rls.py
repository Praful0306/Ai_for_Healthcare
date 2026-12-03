"""Direct PostgreSQL Row-Level Security (FORCE RLS) verification as sahayak_app."""

from __future__ import annotations

from datetime import timedelta
from uuid import UUID

from app.core.ids import generate_asha_id, generate_public_code
from app.core.security import hash_password
from app.core.time import today_ist, utcnow
from app.db.b_models import Appointment, AssistantSession, AssistantTurn, VoiceCall
from app.db.session import SessionLocal, set_rls_vars, system_session
from app.modules.access.models import AccessCode, AccessGrant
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
from app.modules.tasks.models import Task
from sqlalchemy import text

_RLS_TABLES = (
    "patients",
    "encounters",
    "observations",
    "triage_assessments",
    "referrals",
    "referral_packets",
    "consultations",
    "access_codes",
    "access_grants",
    "appointments",
    "tasks",
    "voice_calls",
    "assistant_turns",
)


def _seed_rls_fixture() -> dict[str, UUID]:
    with system_session() as db:
        f1 = Facility(code="F-R1", name="PHC R1", type="PHC", ownership="GOVT", district="Dharwad")
        v1 = Village(code="V-R1", name="Garag", district="Dharwad", state="Karnataka")
        v2 = Village(code="V-R2", name="Mugad", district="Dharwad", state="Karnataka")
        db.add_all([f1, v1, v2])
        db.flush()

        def mk(role: str, name: str, pub: str | None = None) -> User:
            u = User(
                role=role,
                status="ACTIVE",
                public_code=pub,
                password_hash=hash_password("Pass@12345"),
                full_name=name,
            )
            db.add(u)
            db.flush()
            db.add(UserPreference(user_id=u.id, preferred_language="en"))
            return u

        asha1 = mk("asha", "ASHA R1", generate_asha_id())
        asha2 = mk("asha", "ASHA R2", generate_asha_id())
        doc1 = mk("doctor", "Doc R1", generate_public_code("DR"))
        doc2 = mk("doctor", "Doc R2", generate_public_code("DR"))
        cit1 = mk("citizen", "Cit R1")
        cit2 = mk("citizen", "Cit R2")
        admin = mk("admin", "Admin R", generate_public_code("AD"))

        db.add(AshaProfile(user_id=asha1.id, phc_facility_id=f1.id))
        db.add(AshaProfile(user_id=asha2.id, phc_facility_id=f1.id))
        db.add(AshaVillage(asha_user_id=asha1.id, village_id=v1.id))
        db.add(AshaVillage(asha_user_id=asha2.id, village_id=v2.id))
        db.add(
            DoctorProfile(
                user_id=doc1.id,
                registration_number="KMC-R1",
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
                registration_number="KMC-R2",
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

        p1 = Patient(
            health_id=generate_public_code("SH"),
            owner_user_id=cit1.id,
            full_name="RLS Patient 1",
            age_years=30,
            sex="F",
            village_id=v1.id,
            assigned_asha_user_id=asha1.id,
            registered_by=asha1.id,
        )
        db.add(p1)
        db.flush()

        now = utcnow()
        enc = Encounter(
            patient_id=p1.id,
            type="ASHA_HOME_VISIT",
            performed_by_user_id=asha1.id,
            occurred_at=now,
        )
        db.add(enc)
        db.flush()
        db.add(
            Observation(
                patient_id=p1.id,
                encounter_id=enc.id,
                code="bp_systolic",
                value_num=120.0,
                unit="mmHg",
                observed_at=now,
                recorded_by_user_id=asha1.id,
            )
        )
        db.add(
            TriageAssessment(
                patient_id=p1.id,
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
        )
        ref = Referral(
            patient_id=p1.id,
            from_user_id=asha1.id,
            to_facility_id=f1.id,
            to_doctor_id=doc1.id,
            urgency="ROUTINE",
            reason_category="OTHER",
            reason_text="Test",
            status="CREATED",
        )
        db.add(ref)
        db.flush()
        db.add(ReferralPacket(referral_id=ref.id, patient_id=p1.id, content={}))
        db.add(
            Consultation(
                patient_id=p1.id,
                doctor_user_id=doc1.id,
                subjective="S",
                objective="O",
                assessment="A",
                plan="P",
                diagnosis_text="Dx",
                prescription=[],
                signed_at=now,
            )
        )
        db.add(
            AccessCode(
                patient_id=p1.id,
                code_hash="hash_rls_1",
                created_by=asha1.id,
                purpose="GENERAL",
                redeem_by=now + timedelta(hours=24),
            )
        )
        db.add(
            AccessGrant(
                patient_id=p1.id,
                doctor_user_id=doc1.id,
                via="CODE",
                starts_at=now - timedelta(hours=1),
                expires_at=now + timedelta(hours=23),
            )
        )
        db.add(
            Appointment(
                patient_id=p1.id,
                doctor_user_id=doc1.id,
                facility_id=f1.id,
                slot_start=now + timedelta(hours=2),
                slot_end=now + timedelta(hours=2, minutes=15),
                booked_by_kind="ASHA",
            )
        )
        db.add(
            Task(
                assignee_user_id=asha1.id,
                patient_id=p1.id,
                type="FOLLOW_UP",
                title="Follow up",
                due_date=today_ist(),
                priority=2,
                source="MANUAL",
            )
        )
        vc = VoiceCall(
            patient_id=p1.id,
            call_type="APPT_REMINDER",
            to_number_masked="90******01",
            language="kn",
            status="SIMULATED",
        )
        db.add(vc)
        db.flush()
        sess = AssistantSession(user_id=cit1.id, patient_id=p1.id, language="kn")
        db.add(sess)
        db.flush()
        db.add(
            AssistantTurn(
                session_id=sess.id,
                user_id=cit1.id,
                patient_id=p1.id,
                role="user",
                text="Hello",
            )
        )
        db.flush()
        return {
            "p1": p1.id,
            "cit1": cit1.id,
            "cit2": cit2.id,
            "asha1": asha1.id,
            "asha2": asha2.id,
            "doc1": doc1.id,
            "doc2": doc2.id,
            "admin": admin.id,
            "vc1": vc.id,
        }


def test_force_rls_enabled_and_enforced_for_sahayak_app() -> None:
    ids = _seed_rls_fixture()

    with SessionLocal() as db:
        # 1. Verify FORCE ROW LEVEL SECURITY is enabled on all 13 tables
        rows = db.execute(
            text(
                "SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity "
                "FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = 'public' AND c.relname = ANY(:tables)"
            ),
            {"tables": list(_RLS_TABLES)},
        ).all()
        assert len(rows) == len(_RLS_TABLES)
        for name, rls_on, force_on in rows:
            assert rls_on is True, f"RLS disabled on {name}"
            assert force_on is True, f"FORCE RLS disabled on {name}"

        # 2. Out-of-scope actors see 0 rows across ALL 13 FORCE-RLS tables
        out_of_scope_contexts: list[tuple[str, UUID | None, str, UUID | None]] = [
            ("anonymous", None, "anonymous", None),
            ("other_citizen", ids["cit2"], "citizen", None),
            ("other_asha", ids["asha2"], "asha", None),
            ("other_doctor_no_grant", ids["doc2"], "doctor", None),
            ("admin", ids["admin"], "admin", None),
            ("wrong_voice_call", None, "voice", ids["p1"]),  # non-existent voice_call_id
        ]
        for label, uid, role, vcid in out_of_scope_contexts:
            set_rls_vars(db, user_id=uid, role=role, voice_call_id=vcid)
            for table in _RLS_TABLES:
                cnt = db.scalar(text(f"SELECT count(*) FROM public.{table}"))  # noqa: S608
                assert cnt == 0, f"RLS leak for {label} on {table}: saw {cnt} rows"

        # 3. In-scope actors see their rows
        set_rls_vars(db, user_id=ids["cit1"], role="citizen")
        assert db.scalar(text("SELECT count(*) FROM public.patients")) == 1

        set_rls_vars(db, user_id=ids["asha1"], role="asha")
        assert db.scalar(text("SELECT count(*) FROM public.encounters")) == 1

        set_rls_vars(db, user_id=ids["doc1"], role="doctor")
        assert db.scalar(text("SELECT count(*) FROM public.patients")) == 1

        set_rls_vars(db, user_id=None, role="voice", voice_call_id=ids["vc1"])
        assert db.scalar(text("SELECT count(*) FROM public.patients")) == 1
        assert db.scalar(text("SELECT count(*) FROM public.voice_calls")) == 1
