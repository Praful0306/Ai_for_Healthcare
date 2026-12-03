"""Idempotent development demo seed per CONTRACTS.md §10."""

from __future__ import annotations

import sys
from datetime import date, datetime, time, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.ids import generate_access_code, generate_asha_id, generate_public_code
from app.core.security import hash_password
from app.core.time import IST, today_ist, utcnow
from app.db.b_models import Appointment, DoctorAvailability
from app.db.session import system_session
from app.modules.access.models import AccessCode, AccessGrant
from app.modules.auth.models import (
    AshaProfile,
    AshaVillage,
    DoctorProfile,
    User,
    UserPreference,
)
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.facilities.models import Facility, Village
from app.modules.notifications.models import Notification
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral, ReferralPacket
from app.modules.referrals.packet_builder import build_packet_content
from app.modules.tasks.models import Task


def _upsert_facilities(db: Session) -> dict[str, Facility]:
    specs = [
        ("PHC-GARAG", "PHC Garag", "PHC", "GOVT", "Dharwad", "Dharwad", "+918362000101"),
        ("CHC-KALGHATGI", "CHC Kalghatgi", "CHC", "GOVT", "Dharwad", "Kalghatgi", "+918362000102"),
        ("DH-DHARWAD", "DH Dharwad", "DH", "GOVT", "Dharwad", "Dharwad", "+918362000103"),
        (
            "PVT-HUBBALLI",
            "Hubballi City Clinic",
            "PRIVATE_CLINIC",
            "PRIVATE",
            "Dharwad",
            "Hubballi",
            "+918362000104",
        ),
    ]
    out: dict[str, Facility] = {}
    for code, name, ftype, own, dist, block, phone in specs:
        row = db.scalar(select(Facility).where(Facility.code == code))
        if row is None:
            row = Facility(
                code=code,
                name=name,
                type=ftype,
                ownership=own,
                district=dist,
                block=block,
                phone=phone,
            )
            db.add(row)
            db.flush()
        out[name] = row
    return out


def _upsert_villages(db: Session) -> dict[str, Village]:
    specs = [
        ("VLG-GARAG", "Garag", "Dharwad"),
        ("VLG-MUGAD", "Mugad", "Dharwad"),
        ("VLG-AMMINABHAVI", "Amminabhavi", "Dharwad"),
        ("VLG-HEBBALLI", "Hebballi", "Dharwad"),
        ("VLG-KOTUR", "Kotur", "Dharwad"),
        ("VLG-UPPIN", "Uppin Betageri", "Dharwad"),
    ]
    out: dict[str, Village] = {}
    for code, name, block in specs:
        row = db.scalar(select(Village).where(Village.code == code))
        if row is None:
            row = Village(code=code, name=name, block=block, district="Dharwad", state="Karnataka")
            db.add(row)
            db.flush()
        out[name] = row
    return out


def _ensure_user(
    db: Session,
    *,
    role: str,
    username: str | None,
    email: str | None,
    full_name: str,
    password: str,
    public_code: str,
    phone: str | None,
    lang: str,
    has_smartphone: bool = True,
    allow_ai_calls: bool = False,
) -> User:
    existing: User | None = None
    if email:
        existing = db.scalar(select(User).where(User.email == email))
    if existing is None and username:
        existing = db.scalar(select(User).where(User.username == username))
    if existing is not None:
        return existing

    user = User(
        role=role,
        status="ACTIVE",
        username=username,
        email=email,
        public_code=public_code,
        phone=phone,
        password_hash=hash_password(password),
        full_name=full_name,
        must_change_password=False,
    )
    db.add(user)
    db.flush()
    db.add(
        UserPreference(
            user_id=user.id,
            preferred_language=lang,
            has_smartphone=has_smartphone,
            allow_ai_calls=allow_ai_calls,
            allow_ai_calls_at=utcnow() if allow_ai_calls else None,
        )
    )
    db.flush()
    return user


def _seed_doctor_availability(db: Session, doctor_user_id: UUID) -> None:
    existing = db.scalar(
        select(DoctorAvailability.id).where(DoctorAvailability.doctor_user_id == doctor_user_id)
    )
    if existing is not None:
        return
    for day in range(6):  # Mon-Sat 09:00-13:00
        db.add(
            DoctorAvailability(
                doctor_user_id=doctor_user_id,
                day_of_week=day,
                start_time="09:00",
                end_time="13:00",
                slot_minutes=15,
                mode="IN_PERSON",
                active=True,
            )
        )
    db.flush()


def _seed_lakshmi_history(db: Session, patient: Patient, asha: User) -> None:
    existing_obs = db.scalar(select(Observation.id).where(Observation.patient_id == patient.id))
    if existing_obs is not None:
        return
    now = utcnow()
    readings = [
        (21, 118.0, 76.0, 11.2, 58.0, "Routine ANC week 29 checkup"),
        (14, 126.0, 82.0, 10.8, 58.6, "ANC week 30 follow-up; mild fatigue"),
        (7, 134.0, 86.0, 10.5, 59.1, "ANC week 31 check; monitor BP closely"),
    ]
    for days_ago, sys_bp, dia_bp, hb, wt, note in readings:
        occ = now - timedelta(days=days_ago)
        enc = Encounter(
            patient_id=patient.id,
            type="ANC",
            performed_by_user_id=asha.id,
            occurred_at=occ,
            notes=note,
            symptoms=["fatigue"] if days_ago == 14 else [],
            created_by=asha.id,
        )
        db.add(enc)
        db.flush()
        for code, val, unit in [
            ("bp_systolic", sys_bp, "mmHg"),
            ("bp_diastolic", dia_bp, "mmHg"),
            ("hemoglobin", hb, "g/dL"),
            ("weight_kg", wt, "kg"),
        ]:
            db.add(
                Observation(
                    patient_id=patient.id,
                    encounter_id=enc.id,
                    code=code,
                    value_num=val,
                    unit=unit,
                    observed_at=occ,
                    source="MANUAL",
                    recorded_by_user_id=asha.id,
                    created_by=asha.id,
                )
            )
        db.add(
            TriageAssessment(
                patient_id=patient.id,
                encounter_id=enc.id,
                inputs_snapshot={"is_pregnant": True, "vitals": {"bp_systolic": sys_bp}},
                rules_version="2026.12.0",
                risk="MEDIUM" if sys_bp >= 130 else "LOW",
                red_flags=[],
                conditions=[],
                advice_key="anc.monitor",
                advice_text="Continue iron/folic acid tablets and monitor blood pressure.",
                refer=False,
                recommended_urgency="ROUTINE",
                asha_actions=["Check BP again next week"],
                asha_kit_medicines=["IFA tablet"],
                self_care=["Rest on left side", "Eat iron-rich foods"],
                call_108=False,
                disclaimer="Decision support only; consult a qualified doctor.",
                review_status="NOT_REQUIRED",
                created_by=asha.id,
            )
        )
    db.flush()


def _seed_patients(
    db: Session,
    *,
    villages: dict[str, Village],
    asha: User,
    lakshmi_user: User,
    lakshmi_phone: str,
) -> Patient:
    lakshmi = db.scalar(select(Patient).where(Patient.owner_user_id == lakshmi_user.id))
    if lakshmi is None:
        lakshmi = Patient(
            health_id=generate_public_code("SH"),
            owner_user_id=lakshmi_user.id,
            full_name="Lakshmi Devi",
            dob=date(1998, 5, 14),
            age_years=28,
            sex="F",
            phone=lakshmi_phone,
            blood_group="O+",
            village_id=villages["Garag"].id,
            allergies=[],
            chronic_conditions=[],
            current_medications=["IFA 100mg", "Calcium 500mg"],
            is_pregnant=True,
            gestation_weeks=32,
            assigned_asha_user_id=asha.id,
            registered_by=asha.id,
            created_by=asha.id,
            preferred_language="kn",
            has_smartphone=False,
            allow_ai_calls=True,
            allow_ai_calls_at=utcnow(),
        )
        db.add(lakshmi)
        db.flush()
    _seed_lakshmi_history(db, lakshmi, asha)

    sample_names = [
        ("Ramesh Gowda", "M", 46, "Garag", False, None, ["Hypertension"]),
        ("Savita Kulkarni", "F", 24, "Garag", True, 24, []),
        ("Basavaraj Patil", "M", 62, "Garag", False, None, ["Type 2 Diabetes"]),
        ("Kavita Hiremath", "F", 29, "Garag", False, None, []),
        ("Manjunath Shetty", "M", 35, "Garag", False, None, []),
        ("Geeta Joshi", "F", 54, "Garag", False, None, ["Hypertension"]),
        ("Aarav Naik", "M", 4, "Garag", False, None, []),
        ("Ananya Desai", "F", 2, "Garag", False, None, []),
        ("Shankarappa Angadi", "M", 68, "Garag", False, None, ["Asthma"]),
        ("Padma Nadkarni", "F", 31, "Garag", True, 18, []),
        ("Yallappa Kori", "M", 41, "Mugad", False, None, []),
        ("Renuka Biradar", "F", 26, "Mugad", True, 28, []),
        ("Mallikarjun Dodamani", "M", 58, "Mugad", False, None, ["Diabetes"]),
        ("Deepa Chougule", "F", 22, "Mugad", False, None, []),
        ("Praveen Hosmani", "M", 19, "Mugad", False, None, []),
        ("Sumitra Kamble", "F", 49, "Mugad", False, None, ["Anaemia"]),
        ("Raju Teli", "M", 33, "Mugad", False, None, []),
        ("Nirmala Pujari", "F", 37, "Mugad", False, None, []),
        ("Siddharth Kurubar", "M", 7, "Mugad", False, None, []),
    ]
    existing_count = len(
        db.scalars(select(Patient.id).where(Patient.assigned_asha_user_id == asha.id)).all()
    )
    if existing_count < 20:
        for idx, (name, sex, age, v_name, preg, gw, chronic) in enumerate(sample_names, start=2):
            if db.scalar(select(Patient.id).where(Patient.full_name == name)) is not None:
                continue
            db.add(
                Patient(
                    health_id=generate_public_code("SH"),
                    full_name=name,
                    age_years=age,
                    sex=sex,
                    phone=f"+9190000000{idx:02d}",
                    village_id=villages[v_name].id,
                    chronic_conditions=chronic,
                    is_pregnant=preg,
                    gestation_weeks=gw,
                    assigned_asha_user_id=asha.id,
                    registered_by=asha.id,
                    created_by=asha.id,
                    preferred_language="kn",
                    has_smartphone=False,
                    allow_ai_calls=False,
                )
            )
        db.flush()
    return lakshmi


def run_seed_demo() -> None:
    """Seed deterministic demo data (non-production only) and print login summary."""
    if settings.is_prod:
        raise RuntimeError("seed-demo cannot run in production environment.")

    lakshmi_phone = (
        settings.voice_allowed_numbers_list[0]
        if settings.voice_allowed_numbers_list
        else "+919000000001"
    )
    with system_session() as db:
        facilities = _upsert_facilities(db)
        villages = _upsert_villages(db)

        _ensure_user(
            db,
            role="admin",
            username="admin",
            email="admin@demo.sahayak",
            full_name="Sahayak Admin",
            password="Admin@12345",
            public_code=generate_public_code("AD"),
            phone="+919000000099",
            lang="en",
        )

        asha = db.scalar(select(User).where(User.role == "asha", User.full_name == "Sunita Patil"))
        if asha is None:
            asha = _ensure_user(
                db,
                role="asha",
                username="sunita.asha",
                email=None,
                full_name="Sunita Patil",
                password="Asha@12345",
                public_code=generate_asha_id(),
                phone="+919000000010",
                lang="kn",
            )
            db.add(
                AshaProfile(
                    user_id=asha.id,
                    phc_facility_id=facilities["PHC Garag"].id,
                    supervisor_name="Dr. Ramesh Rao",
                )
            )
            db.add(AshaVillage(asha_user_id=asha.id, village_id=villages["Garag"].id))
            db.add(AshaVillage(asha_user_id=asha.id, village_id=villages["Mugad"].id))
            db.flush()

        dr_patil = _ensure_user(
            db,
            role="doctor",
            username="dr.patil",
            email="dr.patil@demo.sahayak",
            full_name="Dr. Prakash Patil",
            password="Doctor@12345",
            public_code=generate_public_code("DR"),
            phone="+919000000020",
            lang="kn",
        )
        if db.get(DoctorProfile, dr_patil.id) is None:
            db.add(
                DoctorProfile(
                    user_id=dr_patil.id,
                    registration_number="KMC-2016-44102",
                    council="Karnataka Medical Council",
                    qualification="MBBS, MD (General Medicine)",
                    specialization="General Medicine",
                    years_experience=10,
                    languages=["kn", "hi", "en"],
                    practice_type="GOVT",
                    facility_id=facilities["CHC Kalghatgi"].id,
                    verification_status="APPROVED",
                    verified_at=utcnow(),
                    decision_reason="Verified against KMC register",
                )
            )
            db.flush()
        _seed_doctor_availability(db, dr_patil.id)

        dr_meera = _ensure_user(
            db,
            role="doctor",
            username="dr.meera",
            email="dr.meera@demo.sahayak",
            full_name="Dr. Meera Kulkarni",
            password="Doctor@12345",
            public_code="",
            phone="+919000000021",
            lang="kn",
        )
        dr_meera.public_code = None
        if db.get(DoctorProfile, dr_meera.id) is None:
            db.add(
                DoctorProfile(
                    user_id=dr_meera.id,
                    registration_number="KMC-2020-78219",
                    council="Karnataka Medical Council",
                    qualification="MBBS, DGO",
                    specialization="Obstetrics & Gynaecology",
                    years_experience=6,
                    languages=["kn", "en"],
                    practice_type="PRIVATE",
                    facility_id=facilities["Hubballi City Clinic"].id,
                    verification_status="PENDING",
                )
            )
            db.flush()

        lakshmi_user = _ensure_user(
            db,
            role="citizen",
            username="lakshmi",
            email="lakshmi@demo.sahayak",
            full_name="Lakshmi Devi",
            password="Citizen@12345",
            public_code="",
            phone=lakshmi_phone,
            lang="kn",
            has_smartphone=False,
            allow_ai_calls=True,
        )
        lakshmi_user.public_code = None
        lakshmi_patient = _seed_patients(
            db,
            villages=villages,
            asha=asha,
            lakshmi_user=lakshmi_user,
            lakshmi_phone=lakshmi_phone,
        )

        if db.scalar(select(Task.id).where(Task.source_ref == "seed:lakshmi-anc")) is None:
            db.add(
                Task(
                    assignee_user_id=asha.id,
                    patient_id=lakshmi_patient.id,
                    type="ANC_DUE",
                    title="Weekly ANC BP check for Lakshmi Devi (32w)",
                    due_date=today_ist(),
                    priority=1,
                    status="PENDING",
                    source="AUTO",
                    source_ref="seed:lakshmi-anc",
                )
            )
        if db.scalar(select(Notification.id).where(Notification.user_id == asha.id)) is None:
            db.add(
                Notification(
                    user_id=asha.id,
                    title="Welcome Sunita",
                    body="You have 1 ANC high-priority visit scheduled today in Garag.",
                    link="/a/today",
                )
            )
        if db.scalar(select(Referral.id)) is None:
            now = utcnow()
            _, code_hash = generate_access_code()
            access_code = AccessCode(
                patient_id=lakshmi_patient.id,
                code_hash=code_hash,
                created_by=asha.id,
                restricted_doctor_id=dr_patil.id,
                restricted_facility_id=facilities["CHC Kalghatgi"].id,
                purpose="REFERRAL",
                redeem_by=now + timedelta(days=7),
            )
            db.add(access_code)
            db.flush()

            triage_id = db.scalar(
                select(TriageAssessment.id)
                .where(TriageAssessment.patient_id == lakshmi_patient.id)
                .order_by(TriageAssessment.created_at.desc())
                .limit(1)
            )
            referral = Referral(
                patient_id=lakshmi_patient.id,
                triage_id=triage_id,
                from_user_id=asha.id,
                to_facility_id=facilities["CHC Kalghatgi"].id,
                to_doctor_id=dr_patil.id,
                urgency="URGENT",
                reason_category="SUSPECTED_PREECLAMPSIA",
                reason_text="Rising BP (134/86 mmHg) at 32 weeks gestation; evaluate ANC plan.",
                status="CREATED",
                access_code_id=access_code.id,
                created_by=asha.id,
            )
            db.add(referral)
            db.flush()

            packet_json = build_packet_content(
                db,
                patient=lakshmi_patient,
                asha_user=asha,
                triage_id=triage_id,
                urgency="URGENT",
                reason_category="SUSPECTED_PREECLAMPSIA",
                reason_text=referral.reason_text,
            )
            db.add(
                ReferralPacket(
                    referral_id=referral.id,
                    patient_id=lakshmi_patient.id,
                    content=packet_json,
                )
            )

            slot_dt = datetime.combine(today_ist(), time(11, 0), tzinfo=IST)
            if slot_dt < now:
                slot_dt = (now + timedelta(hours=2)).replace(minute=0, second=0, microsecond=0)
            appt = Appointment(
                patient_id=lakshmi_patient.id,
                doctor_user_id=dr_patil.id,
                facility_id=facilities["CHC Kalghatgi"].id,
                slot_start=slot_dt,
                slot_end=slot_dt + timedelta(minutes=15),
                mode="IN_PERSON",
                status="BOOKED",
                reason="ANC 32w blood pressure follow-up",
                booked_by_kind="ASHA",
                booked_by_user_id=asha.id,
                referral_id=referral.id,
                confirmation_status="CONFIRMED_BY_PATIENT",
                created_by=asha.id,
            )
            db.add(appt)
            db.flush()
            referral.appointment_id = appt.id

            db.add(
                AccessGrant(
                    patient_id=lakshmi_patient.id,
                    doctor_user_id=dr_patil.id,
                    via="APPOINTMENT",
                    source_id=appt.id,
                    starts_at=now,
                    expires_at=now + timedelta(hours=24),
                )
            )
        db.flush()

        sys.stdout.write(
            "Seeded Sahayak AI demo data:\n"
            "  Admin   : admin / Admin@12345\n"
            f"  ASHA    : {asha.public_code} (Sunita Patil, Garag + Mugad) / Asha@12345\n"
            "  Doctor  : dr.patil@demo.sahayak (APPROVED, CHC Kalghatgi) / Doctor@12345\n"
            "  Doctor  : dr.meera@demo.sahayak (PENDING, Hubballi City Clinic) / Doctor@12345\n"
            f"  Citizen : lakshmi@demo.sahayak (Lakshmi Devi, kn, 32w pregnant, "
            f"SH={lakshmi_patient.health_id}) / Citizen@12345\n"
        )
