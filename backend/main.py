import secrets
import string
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .config import EPIDEMIC_THRESHOLD, PROJECT_ROOT, UPLOADS_DIR
from .database import Base, engine, get_db
from .middleware import (
    RateLimitMiddleware,
    create_access_token,
    decode_token,
    get_current_user,
    get_optional_user,
    hash_password,
)
from .models import (
    Appointment,
    ChatMessage,
    DiagnosisLog,
    MedicalReport,
    Notification,
    Patient,
    ReferralLog,
    ShareCodeAccess,
    User,
)
from .rag.vector_store import get_vector_store
from .schemas import (
    AppointmentCreate,
    AppointmentPatch,
    AshaLoginRequest,
    ChatRequest,
    DiagnoseRequest,
    DoctorLoginRequest,
    LoginRequest,
    PatientCreate,
    PatientGoogleLoginRequest,
    PatientSendOtpRequest,
    PatientUpdate,
    PatientVerifyOtpRequest,
    PreferencesPatch,
    ReferralRequest,
    RegisterRequest,
    ShareCodeGenerateRequest,
    ShareCodeToggleRequest,
    ShareCodeValidateRequest,
    SyncBatchRequest,
    TtsRequest,
)
from .services.llm_chain import extract_report_fields, run_diagnosis_chain, run_role_chat
from .services.media_service import generate_referral_pdf, synthesize_tts, transcribe_audio

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Sahayak AI Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _generate_share_code(length: int = 8) -> str:
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _scoped_patients_query(db: Session, user: Optional[User]):
    q = db.query(Patient)
    if not user:
        return q
    if user.role == "asha":
        return q.filter(or_(Patient.asha_worker_id == user.id, Patient.asha_worker_id.is_(None)))
    if user.role == "patient":
        return q.filter(or_(Patient.user_id == user.id, Patient.firebase_uid == user.firebase_uid))
    if user.role == "doctor":
        now = datetime.now(timezone.utc)
        access_ids = [
            row.patient_id
            for row in db.query(ShareCodeAccess)
            .filter(
                ShareCodeAccess.doctor_id == user.id,
                ShareCodeAccess.active.is_(True),
                ShareCodeAccess.expires_at > now,
            )
            .all()
        ]
        if not access_ids:
            return q.filter(Patient.id == -1)
        return q.filter(Patient.id.in_(access_ids))
    return q


def _patient_to_dict(p: Patient) -> Dict[str, Any]:
    return {
        "id": p.id,
        "name": p.name,
        "age": p.age,
        "gender": p.gender,
        "phone": p.phone,
        "email": p.email,
        "village": p.village,
        "district": p.district,
        "medical_history": p.medical_history,
        "is_pregnant": p.is_pregnant,
        "weight_kg": p.weight_kg,
        "blood_group": p.blood_group,
        "share_code": p.share_code,
        "share_code_active": p.share_code_active,
        "firebase_uid": p.firebase_uid,
        "user_id": p.user_id,
        "asha_worker_id": p.asha_worker_id,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def _check_epidemic_alert(db: Session, district: Optional[str], disease_name: str, window_days: int = 14) -> Optional[str]:
    if not district or not disease_name:
        return None
    since = datetime.now(timezone.utc) - timedelta(days=window_days)
    count = (
        db.query(DiagnosisLog)
        .filter(
            DiagnosisLog.district == district,
            DiagnosisLog.disease_name == disease_name,
            DiagnosisLog.created_at >= since,
        )
        .count()
    )
    if count >= EPIDEMIC_THRESHOLD:
        alert_msg = (
            f"EPIDEMIC ALERT: {count} cases of {disease_name} reported in {district} "
            f"within {window_days} days (threshold: {EPIDEMIC_THRESHOLD})."
        )
        db.add(
            Notification(
                role="asha",
                type="outbreak_alert",
                title=f"Outbreak Alert: {disease_name} in {district}",
                message=alert_msg,
                read=False,
            )
        )
        db.commit()
        return alert_msg
    return None


# ---------------- AUTH ----------------

@app.post("/auth/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    fb_uid = payload.firebase_uid
    if payload.id_token and not fb_uid:
        decoded = decode_token(payload.id_token)
        fb_uid = decoded.get("firebase_uid") or decoded.get("sub")
    if not fb_uid:
        fb_uid = f"local_{secrets.token_hex(8)}"

    existing = db.query(User).filter(User.firebase_uid == fb_uid).first()
    if existing:
        token = create_access_token(existing)
        return {"access_token": token, "token_type": "bearer", "user": {"id": existing.id, "name": existing.name, "role": existing.role, "firebase_uid": existing.firebase_uid}}

    user = User(
        firebase_uid=fb_uid,
        email=payload.email,
        name=payload.name,
        role=payload.role,
        preferred_language=payload.preferred_language,
        district=payload.district,
        password_hash=hash_password(payload.password) if payload.password else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "role": user.role,
            "firebase_uid": user.firebase_uid,
            "preferences": {"language": user.preferred_language},
        },
    }


@app.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = None
    if payload.id_token:
        decoded = decode_token(payload.id_token)
        fb_uid = decoded.get("firebase_uid") or decoded.get("sub")
        if fb_uid:
            user = db.query(User).filter(User.firebase_uid == fb_uid).first()
    elif payload.firebase_uid:
        user = db.query(User).filter(User.firebase_uid == payload.firebase_uid).first()
    elif payload.email:
        user = db.query(User).filter(User.email == payload.email).first()
        if user and user.password_hash and payload.password:
            if user.password_hash != hash_password(payload.password):
                raise HTTPException(status_code=401, detail="Invalid credentials")

    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "role": user.role,
            "firebase_uid": user.firebase_uid,
            "preferences": {"language": user.preferred_language},
        },
    }


@app.post("/auth/logout")
def logout():
    return {"logged_out": True}


# In-memory OTP store for Patient phone login: phone -> (otp, expires_at)
_PATIENT_OTP_STORE: Dict[str, tuple[str, datetime]] = {}


def _issue_user_token(user: User) -> Dict[str, Any]:
    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "role": user.role,
            "firebase_uid": user.firebase_uid,
            "district": user.district,
            "preferences": {"language": user.preferred_language},
        },
    }


@app.post("/auth/asha-login")
def asha_login(payload: AshaLoginRequest, db: Session = Depends(get_db)):
    clean_id = payload.asha_id.strip().upper()
    fb_uid = f"asha_{clean_id}"
    user = db.query(User).filter(User.firebase_uid == fb_uid).first()
    if not user:
        user = User(
            firebase_uid=fb_uid,
            name=payload.name or f"ASHA {clean_id}",
            role="asha",
            district=payload.district or "Mysuru",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return _issue_user_token(user)


@app.post("/auth/doctor-login")
def doctor_login(payload: DoctorLoginRequest, db: Session = Depends(get_db)):
    clean_id = payload.doctor_id.strip().upper()
    fb_uid = f"doc_{clean_id}"
    user = db.query(User).filter(User.firebase_uid == fb_uid).first()
    if not user:
        user = User(
            firebase_uid=fb_uid,
            name=payload.name or f"Dr. {clean_id}",
            role="doctor",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return _issue_user_token(user)


@app.post("/auth/patient/send-otp")
def patient_send_otp(payload: PatientSendOtpRequest):
    phone = payload.phone.strip()
    otp = "".join(secrets.choice(string.digits) for _ in range(6))
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
    _PATIENT_OTP_STORE[phone] = (otp, expires_at)
    return {"sent": True, "phone": phone, "expires_in_seconds": 300, "dev_otp": otp}


@app.post("/auth/patient/verify-otp")
def patient_verify_otp(payload: PatientVerifyOtpRequest, db: Session = Depends(get_db)):
    phone = payload.phone.strip()
    record = _PATIENT_OTP_STORE.get(phone)
    if not record:
        raise HTTPException(status_code=400, detail="No OTP requested for this phone number")
    expected_otp, expires_at = record
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="OTP expired. Please request a new one.")
    if payload.otp.strip() != expected_otp:
        raise HTTPException(status_code=401, detail="Invalid OTP code")

    _PATIENT_OTP_STORE.pop(phone, None)
    fb_uid = f"phone_{phone}"
    user = db.query(User).filter(User.firebase_uid == fb_uid).first()
    if not user:
        user = User(
            firebase_uid=fb_uid,
            name=payload.name or f"Patient {phone[-4:]}",
            role="patient",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    existing_pat = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not existing_pat:
        db.add(
            Patient(
                name=user.name,
                age=30,
                gender="other",
                phone=phone,
                share_code=_generate_share_code(),
                share_code_active=True,
                user_id=user.id,
                firebase_uid=fb_uid,
            )
        )
        db.commit()
    return _issue_user_token(user)


@app.post("/auth/patient/google-login")
def patient_google_login(payload: PatientGoogleLoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    fb_uid = f"google_{email}"
    user = db.query(User).filter(User.firebase_uid == fb_uid).first()
    if not user:
        user = User(
            firebase_uid=fb_uid,
            email=email,
            name=payload.name or email.split("@")[0].title(),
            role="patient",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    existing_pat = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not existing_pat:
        db.add(
            Patient(
                name=user.name,
                age=30,
                gender="other",
                email=email,
                share_code=_generate_share_code(),
                share_code_active=True,
                user_id=user.id,
                firebase_uid=fb_uid,
            )
        )
        db.commit()
    return _issue_user_token(user)


@app.get("/auth/verify")
def verify_token(user: User = Depends(get_current_user)):
    return {
        "valid": True,
        "id": user.id,
        "name": user.name,
        "role": user.role,
        "firebase_uid": user.firebase_uid,
        "preferences": {"language": user.preferred_language},
    }


@app.get("/auth/me")
def get_me(user: User = Depends(get_current_user)):
    return {
        "id": user.id,
        "name": user.name,
        "role": user.role,
        "roles": [user.role],
        "firebase_uid": user.firebase_uid,
        "district": user.district,
        "preferences": {"language": user.preferred_language},
    }


@app.patch("/auth/preferences")
def update_preferences(payload: PreferencesPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.preferred_language = payload.language
    db.commit()
    return {"language": user.preferred_language}


# ---------------- DIAGNOSE & EXTRACTION ----------------

@app.get("/diagnose/health")
def diagnose_health():
    vs = get_vector_store()
    return {
        "status": "ok",
        "vector_store_backend": vs.backend,
        "icmr_documents_loaded": len(vs.documents),
        "llm_tiers": ["groq", "gemini", "huggingface", "icmr_rule_engine"],
    }


@app.post("/diagnose")
async def diagnose(
    payload: DiagnoseRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    patient = None
    if payload.patient_id:
        patient = db.query(Patient).filter(Patient.id == payload.patient_id).first()

    district = payload.district or (patient.district if patient else None) or (user.district if user else None)
    result = await run_diagnosis_chain(
        transcription=payload.transcription,
        vitals=payload.vitals,
        additional_context=payload.additional_context,
        language=payload.language,
    )

    log = DiagnosisLog(
        patient_id=patient.id if patient else payload.patient_id,
        asha_worker_id=user.id if user and user.role == "asha" else None,
        district=district,
        language=payload.language,
        symptoms=payload.transcription,
        disease_name=result["disease_name"],
        diagnosis=result["diagnosis"],
        risk_level=result["risk_level"],
        confidence_pct=result["confidence_pct"],
        refer_to_hospital=result["refer_to_hospital"],
        action_items=result["action_items"],
        recommendations=result["recommendations"],
        medications_suggested=result["medications_suggested"],
        warning_signs=result["warning_signs"],
        followup_days=result["followup_days"],
        sources=result["sources"],
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    community_alert = _check_epidemic_alert(db, district, result["disease_name"])
    if community_alert:
        log.community_alert = community_alert
        db.commit()

    return {
        "id": log.id,
        **result,
        "community_alert": community_alert,
    }


@app.get("/diagnose/history")
def diagnose_history(
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(DiagnosisLog).order_by(DiagnosisLog.created_at.desc())
    if user:
        scoped_pids = [p.id for p in _scoped_patients_query(db, user).all()]
        if user.role == "asha":
            q = q.filter(or_(DiagnosisLog.asha_worker_id == user.id, DiagnosisLog.patient_id.in_(scoped_pids)))
        elif scoped_pids:
            q = q.filter(DiagnosisLog.patient_id.in_(scoped_pids))
        else:
            return []

    rows = q.limit(50).all()
    return [
        {
            "id": r.id,
            "patient_id": r.patient_id,
            "symptoms": r.symptoms,
            "disease_name": r.disease_name,
            "diagnosis": r.diagnosis,
            "risk_level": r.risk_level,
            "confidence_pct": r.confidence_pct,
            "refer_to_hospital": r.refer_to_hospital,
            "warning_signs": r.warning_signs,
            "followup_days": r.followup_days,
            "community_alert": r.community_alert,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@app.post("/diagnose/extract-file")
async def extract_file(
    file: UploadFile = File(...),
    patient_id: int = Form(...),
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    file_bytes = await file.read()
    save_path = UPLOADS_DIR / f"{patient_id}_{secrets.token_hex(4)}_{file.filename}"
    save_path.write_bytes(file_bytes)

    result = await extract_report_fields(file_bytes, file.filename or "report.pdf", file.content_type or "")
    ext = result["extracted"]

    report = MedicalReport(
        patient_id=patient_id,
        report_title=ext.get("report_title"),
        report_type=ext.get("report_type"),
        bp=ext.get("bp"),
        hr=ext.get("hr"),
        temp=ext.get("temp"),
        spo2=ext.get("spo2"),
        weight_kg=ext.get("weight_kg"),
        sugar_fasting=ext.get("sugar_fasting"),
        sugar_post=ext.get("sugar_post"),
        cholesterol=ext.get("cholesterol"),
        hemoglobin=ext.get("hemoglobin"),
        creatinine=ext.get("creatinine"),
        symptoms=ext.get("symptoms"),
        diagnosis=ext.get("diagnosis"),
        medications=ext.get("medications"),
        notes=ext.get("notes"),
        risk_level=result["risk_level"],
        ai_risk_level=result["ai_risk_level"],
        ai_summary=result["ai_summary"],
        ai_confidence=result["ai_confidence"],
        is_ai_extracted=result["is_ai_extracted"],
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return {**result, "report_id": report.id}


# ---------------- MEDIA: TRANSCRIBE & TTS ----------------

@app.post("/transcribe")
async def transcribe_endpoint(
    file: UploadFile = File(...),
    language: Optional[str] = Form(default=None),
):
    file_bytes = await file.read()
    return await transcribe_audio(file_bytes, file.filename or "audio.wav", language=language)


@app.post("/tts")
def tts_endpoint(payload: TtsRequest):
    return synthesize_tts(payload.text, payload.language)


# ---------------- PATIENT CRUD & SEARCH ----------------

@app.post("/patient")
def create_patient(
    payload: PatientCreate,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    code = _generate_share_code()
    while db.query(Patient).filter(Patient.share_code == code).first():
        code = _generate_share_code()

    patient = Patient(
        **payload.model_dump(),
        share_code=code,
        share_code_active=True,
        asha_worker_id=user.id if user and user.role == "asha" else None,
        user_id=user.id if user and user.role == "patient" else None,
        firebase_uid=user.firebase_uid if user and user.role == "patient" else None,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)
    return _patient_to_dict(patient)


@app.get("/patient/search")
def search_patients(
    q: str = Query(..., min_length=1),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    term = f"%{q.strip()}%"
    query = _scoped_patients_query(db, user).filter(
        or_(
            Patient.name.ilike(term),
            Patient.phone.ilike(term),
            Patient.village.ilike(term),
            Patient.district.ilike(term),
        )
    )
    return [_patient_to_dict(p) for p in query.limit(25).all()]


@app.get("/patient")
def list_or_get_patients(
    patient_id: Optional[int] = Query(default=None),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = _scoped_patients_query(db, user)
    if patient_id is not None:
        p = q.filter(Patient.id == patient_id).first()
        if not p:
            raise HTTPException(status_code=404, detail="Patient not found")
        return _patient_to_dict(p)

    patients = q.order_by(Patient.created_at.desc()).all()
    results = []
    for p in patients:
        d = _patient_to_dict(p)
        last_diag = (
            db.query(DiagnosisLog)
            .filter(DiagnosisLog.patient_id == p.id)
            .order_by(DiagnosisLog.created_at.desc())
            .first()
        )
        d["last_visit"] = last_diag.created_at.isoformat() if last_diag else d["created_at"]
        d["risk_level"] = last_diag.risk_level if last_diag else "LOW"
        d["urgent_attention"] = d["risk_level"] == "HIGH"
        results.append(d)
    return results


@app.patch("/patient/{patient_id}")
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    p = _scoped_patients_query(db, user).filter(Patient.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return _patient_to_dict(p)


@app.delete("/patient/{patient_id}")
def delete_patient(
    patient_id: int,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    p = _scoped_patients_query(db, user).filter(Patient.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    db.delete(p)
    db.commit()
    return {"deleted": True, "id": patient_id}


# ---------------- SHARE CODE ----------------

@app.post("/share-code")
def generate_share_code(
    payload: ShareCodeGenerateRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if payload.patient_id:
        patient = db.query(Patient).filter(Patient.id == payload.patient_id).first()
    elif user:
        patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    else:
        patient = None

    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    code = _generate_share_code()
    patient.share_code = code
    patient.share_code_active = True

    assigned_doctor = None
    if payload.doctor_code:
        doc_uid = f"doc_{payload.doctor_code.strip().upper()}"
        assigned_doctor = db.query(User).filter(User.firebase_uid == doc_uid, User.role == "doctor").first()

    access = ShareCodeAccess(
        patient_id=patient.id,
        doctor_id=assigned_doctor.id if assigned_doctor else None,
        code=code,
        active=True,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=payload.expires_hours),
    )
    db.add(access)
    if assigned_doctor:
        db.add(
            Notification(
                user_id=assigned_doctor.id,
                role="doctor",
                type="share_code_access",
                title="New Patient Assigned",
                message=f"ASHA assigned {patient.name} to you using code {code}.",
            )
        )
    db.commit()
    return {
        "patient_id": patient.id,
        "patient_name": patient.name,
        "share_code": code,
        "assigned_doctor": assigned_doctor.name if assigned_doctor else None,
        "active": True,
        "expires_at": access.expires_at.isoformat(),
    }


@app.post("/share-code/validate")
@app.post("/doctor/access-patient")
def validate_share_code(
    payload: ShareCodeValidateRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    code = (payload.code or payload.share_code or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Share code is required")

    patient = db.query(Patient).filter(Patient.share_code == code, Patient.share_code_active.is_(True)).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Invalid or inactive share code")

    now = datetime.now(timezone.utc)
    access = ShareCodeAccess(
        patient_id=patient.id,
        doctor_id=user.id if user else None,
        code=code,
        active=True,
        expires_at=now + timedelta(hours=24),
        used_at=now,
    )
    db.add(access)
    db.add(
        Notification(
            user_id=patient.user_id,
            role="patient",
            type="share_code_access",
            title="Doctor Access Granted",
            message=f"Dr. {user.name if user else 'Clinician'} unlocked your health record.",
        )
    )
    db.commit()
    return {"unlocked": True, "patient": _patient_to_dict(patient), "expires_at": access.expires_at.isoformat()}


@app.patch("/patient/share-code")
def toggle_share_code(
    payload: ShareCodeToggleRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient record not found")
    patient.share_code_active = payload.active
    db.commit()
    return {"share_code": patient.share_code, "active": patient.share_code_active}


@app.post("/patient/share-code/regenerate")
def regenerate_share_code(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient record not found")
    patient.share_code = _generate_share_code()
    patient.share_code_active = True
    db.commit()
    return {"share_code": patient.share_code, "active": True}


# ---------------- REFERRALS ----------------

@app.post("/referral")
def create_referral(payload: ReferralRequest, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    ref = ReferralLog(
        patient_id=patient.id,
        diagnosis=payload.diagnosis,
        recommendations=payload.recommendations,
        referring_doctor=payload.referring_doctor,
        referred_to=payload.referred_to,
        notes=payload.notes,
        pdf_path="",
    )
    db.add(ref)
    db.commit()
    db.refresh(ref)

    pdf_path = generate_referral_pdf(
        referral_id=ref.id,
        patient_name=patient.name,
        patient_age=patient.age,
        patient_gender=patient.gender,
        village=patient.village,
        district=patient.district,
        diagnosis=payload.diagnosis,
        recommendations=payload.recommendations,
        referring_doctor=payload.referring_doctor,
        referred_to=payload.referred_to,
        notes=payload.notes,
    )
    ref.pdf_path = str(pdf_path)
    db.commit()
    return {"referral_id": ref.id, "file_path": str(pdf_path), "download_url": f"/referral/download/{ref.id}"}


@app.get("/referral/download/{referral_id}")
def download_referral(referral_id: int, db: Session = Depends(get_db)):
    ref = db.query(ReferralLog).filter(ReferralLog.id == referral_id).first()
    if not ref or not Path(ref.pdf_path).exists():
        raise HTTPException(status_code=404, detail="Referral PDF not found")
    return FileResponse(ref.pdf_path, media_type="application/pdf", filename=f"referral_{referral_id}.pdf")


# ---------------- ANALYTICS & HEATMAP ----------------

@app.get("/analytics/heatmap")
def analytics_heatmap(window_days: int = Query(default=30, ge=1, le=365), db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(days=window_days)
    logs = db.query(DiagnosisLog).filter(DiagnosisLog.created_at >= since).all()

    counts: Dict[str, Counter] = defaultdict(Counter)
    for log in logs:
        dist = log.district or "Unknown"
        dis = log.disease_name or "Unspecified"
        counts[dist][dis] += 1

    districts = []
    for dist, disease_counts in counts.items():
        alerts = [dis for dis, c in disease_counts.items() if c >= EPIDEMIC_THRESHOLD]
        districts.append(
            {
                "district": dist,
                "diseases": dict(disease_counts),
                "total_cases": sum(disease_counts.values()),
                "community_alert": len(alerts) > 0,
                "epidemic_diseases": alerts,
            }
        )
    return {"window_days": window_days, "epidemic_threshold": EPIDEMIC_THRESHOLD, "districts": districts}


@app.get("/analytics/stats")
def analytics_stats(
    role: Optional[str] = Query(default=None),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    effective_role = role or (user.role if user else "global")
    patients = _scoped_patients_query(db, user).all()
    patient_ids = [p.id for p in patients]

    reports = db.query(MedicalReport).filter(MedicalReport.patient_id.in_(patient_ids)).all() if patient_ids else []
    if user and user.role == "asha":
        diagnoses = db.query(DiagnosisLog).filter(
            or_(DiagnosisLog.asha_worker_id == user.id, DiagnosisLog.patient_id.in_(patient_ids))
        ).all()
    elif patient_ids:
        diagnoses = db.query(DiagnosisLog).filter(DiagnosisLog.patient_id.in_(patient_ids)).all()
    else:
        diagnoses = db.query(DiagnosisLog).all() if not user else []

    disease_dist = dict(Counter(d.disease_name or "Unspecified" for d in diagnoses))
    high_risk_count = sum(1 for d in diagnoses if d.risk_level == "HIGH")
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    diagnoses_today = sum(1 for d in diagnoses if d.created_at and _as_utc(d.created_at) >= today_start)
    followups_due_today = sum(
        1
        for d in diagnoses
        if not d.followup_closed
        and d.created_at
        and (_as_utc(d.created_at) + timedelta(days=d.followup_days or 3)).date() <= datetime.now(timezone.utc).date()
    )

    # Gamification (ASHA)
    followups_closed = sum(1 for d in diagnoses if d.followup_closed)
    impact_score = len(patients) * 10 + len(diagnoses) * 15 + followups_closed * 20 + len(reports) * 10
    badges = []
    if len(patients) >= 1:
        badges.append("First Patient Registered")
    if len(diagnoses) >= 5:
        badges.append("Diagnostic Champion")
    if followups_closed >= 3:
        badges.append("Follow-up Guardian")

    return {
        "role": effective_role,
        "patients_count": len(patients),
        "reports_count": len(reports),
        "diagnoses_count": len(diagnoses),
        "disease_distribution": disease_dist,
        "patients_registered_month": len(patients),
        "diagnoses_today": diagnoses_today,
        "high_risk_count": high_risk_count,
        "high_risk_alerts": high_risk_count,
        "follow_ups_due_today": followups_due_today,
        "outbreak_alerts_count": sum(1 for d in diagnoses if d.community_alert),
        "current_streak": min(30, len({d.created_at.date() for d in diagnoses if d.created_at})),
        "impact_score": impact_score,
        "badges_earned": badges,
        "badges_earned_count": len(badges),
        "next_badge_threshold": ((impact_score // 100) + 1) * 100,
    }


# ---------------- PROACTIVE BRIEFING & HMIS ----------------

@app.get("/agent/proactive")
def proactive_briefing(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    patients = _scoped_patients_query(db, user).all()
    pids = [p.id for p in patients]
    diagnoses = db.query(DiagnosisLog).filter(DiagnosisLog.patient_id.in_(pids)).all() if pids else []

    overdue = []
    high_risk = []
    for d in diagnoses:
        if not d.followup_closed and d.created_at and (_as_utc(d.created_at) + timedelta(days=d.followup_days or 3)) < now:
            overdue.append({"diagnosis_id": d.id, "patient_id": d.patient_id, "summary": f"Overdue follow-up for {d.disease_name}"})
        if d.risk_level == "HIGH":
            high_risk.append({"diagnosis_id": d.id, "patient_id": d.patient_id, "summary": f"High risk: {d.diagnosis}"})

    anc_due = [
        {"patient_id": p.id, "patient_name": p.name, "summary": f"ANC checkup due for {p.name} ({p.village or 'village'})"}
        for p in patients
        if p.is_pregnant
    ]

    heatmap = analytics_heatmap(window_days=14, db=db)
    outbreaks = [d for d in heatmap["districts"] if d["community_alert"]]

    return {
        "overdue_follow_ups": overdue,
        "high_risk_patients": high_risk,
        "upcoming_anc_immunization": anc_due,
        "outbreak_alerts": outbreaks,
    }


@app.post("/reports/hmis")
@app.get("/reports/hmis")
def hmis_report(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    patients = _scoped_patients_query(db, user).all()
    diagnoses = db.query(DiagnosisLog).all()
    referrals = db.query(ReferralLog).all()

    by_disease = dict(Counter(d.disease_name or "Unspecified" for d in diagnoses))
    by_district = dict(Counter(d.district or "Unknown" for d in diagnoses))

    return {
        "report_period": datetime.now(timezone.utc).strftime("%Y-%m"),
        "total_patients": len(patients),
        "total_diagnoses": len(diagnoses),
        "high_risk_count": sum(1 for d in diagnoses if d.risk_level == "HIGH"),
        "total_referrals": len(referrals),
        "diagnoses_by_disease": by_disease,
        "district_breakdown": by_district,
    }


# ---------------- APPOINTMENTS ----------------

@app.post("/appointments")
def create_appointment(payload: AppointmentCreate, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    appt = Appointment(**payload.model_dump())
    db.add(appt)
    db.add(
        Notification(
            user_id=payload.doctor_id,
            role="doctor",
            type="new_appointment",
            title="New Appointment Request",
            message=f"Appointment requested by {patient.name} for {payload.slot_time} ({payload.booking_channel}).",
        )
    )
    db.commit()
    db.refresh(appt)
    return {
        "id": appt.id,
        "patient_id": appt.patient_id,
        "doctor_id": appt.doctor_id,
        "slot_time": appt.slot_time,
        "visit_type": appt.visit_type,
        "status": appt.status,
        "booking_channel": appt.booking_channel,
    }


@app.get("/appointments")
def list_appointments(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    q = db.query(Appointment).order_by(Appointment.created_at.desc())
    if user:
        if user.role == "doctor":
            q = q.filter(or_(Appointment.doctor_id == user.id, Appointment.doctor_id.is_(None)))
        elif user.role == "patient":
            pids = [p.id for p in _scoped_patients_query(db, user).all()]
            q = q.filter(Appointment.patient_id.in_(pids)) if pids else q.filter(Appointment.id == -1)

    rows = q.all()
    return [
        {
            "id": a.id,
            "patient_id": a.patient_id,
            "doctor_id": a.doctor_id,
            "slot_time": a.slot_time,
            "visit_type": a.visit_type,
            "status": a.status,
            "booking_channel": a.booking_channel,
        }
        for a in rows
    ]


@app.patch("/appointments/{appointment_id}")
def update_appointment(appointment_id: int, payload: AppointmentPatch, db: Session = Depends(get_db)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(appt, k, v)
    db.commit()
    db.refresh(appt)
    return {"id": appt.id, "status": appt.status, "slot_time": appt.slot_time}


# ---------------- CHAT & NOTIFICATIONS ----------------

@app.post("/chat")
async def chat_endpoint(
    payload: ChatRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    role = payload.role or (user.role if user else "patient")
    history_rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == payload.session_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    history = [{"sender": h.sender, "message": h.message} for h in history_rows]

    db.add(ChatMessage(session_id=payload.session_id, user_id=user.id if user else None, role=role, sender="user", message=payload.message))
    result = await run_role_chat(payload.message, role, payload.language, history)
    db.add(ChatMessage(session_id=payload.session_id, user_id=user.id if user else None, role=role, sender="assistant", message=result["reply"]))
    db.commit()
    return result


@app.get("/notifications")
def list_notifications(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    q = db.query(Notification).order_by(Notification.created_at.desc())
    if user:
        q = q.filter(or_(Notification.user_id == user.id, Notification.role == user.role))
    rows = q.limit(30).all()
    return {
        "unread_count": sum(1 for r in rows if not r.read),
        "notifications": [
            {
                "id": r.id,
                "type": r.type,
                "title": r.title,
                "message": r.message,
                "read": r.read,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


# ---------------- OFFLINE SYNC ----------------

@app.get("/sync/status")
def sync_status():
    return {"queued_count": 0, "status": "ready"}


@app.post("/sync")
async def sync_batch(
    payload: SyncBatchRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    synced_ids = []
    errors = []

    for item in payload.actions:
        try:
            if item.type == "create_patient":
                p_data = PatientCreate(**item.payload)
                create_patient(p_data, user=user, db=db)
                synced_ids.append(item.id)
            elif item.type == "diagnose":
                d_data = DiagnoseRequest(**item.payload)
                await diagnose(d_data, user=user, db=db)
                synced_ids.append(item.id)
            else:
                errors.append({"id": item.id, "error": f"Unknown action type: {item.type}"})
        except Exception as exc:
            errors.append({"id": item.id, "error": str(exc)})

    return {"synced_count": len(synced_ids), "synced_ids": synced_ids, "errors": errors}


# Serve existing static frontend files (hero index.html, dashboard.html, src/) without modifying index.html
app.mount("/", StaticFiles(directory=str(PROJECT_ROOT), html=True), name="static")
