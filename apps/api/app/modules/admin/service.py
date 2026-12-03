"""Admin management service: overview, doctor verification, ASHA issuance, audit."""

from __future__ import annotations

import secrets
import string
from datetime import timedelta
from typing import cast
from uuid import UUID

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.contracts.schemas import (
    ActorRole,
    AdminCreateAshaRequest,
    AdminOverview,
    AshaSummary,
    AuditEntry,
    DoctorApplication,
    DoctorVerificationStatus,
    Lang,
    Page,
    PracticeType,
    UserStatus,
)
from app.contracts.schemas import (
    CredentialSlip as CredentialSlipSchema,
)
from app.contracts.schemas import (
    Village as VillageSchema,
)
from app.core.config import settings
from app.core.errors import NotFound, ValidationErr
from app.core.ids import generate_asha_id, generate_public_code
from app.core.logging import mask_phone
from app.core.security import hash_password
from app.core.time import today_ist, utcnow
from app.db.b_models import Appointment, VoiceBudget
from app.db.session import system_session
from app.modules.access.models import AccessGrant
from app.modules.admin.slip_pdf import render_credential_slip_pdf
from app.modules.audit import service as audit_service
from app.modules.audit.models import AuditLog
from app.modules.auth.helpers import normalize_phone
from app.modules.auth.models import (
    AshaProfile,
    AshaVillage,
    AuthSession,
    CredentialSlip,
    DoctorProfile,
    User,
    UserPreference,
)
from app.modules.facilities.models import Facility, Village
from app.modules.notifications import service as notify_service
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral

_TEMP_PW_ALPHABET = string.ascii_uppercase + string.ascii_lowercase + string.digits


def _generate_temp_password() -> str:
    """Generate a CSPRNG temporary password meeting complexity and length >= 10."""
    core = "".join(secrets.choice(_TEMP_PW_ALPHABET) for _ in range(8))
    return f"{core}!9"


def get_overview() -> AdminOverview:
    """Return aggregate KPI counts using system_session (no patient rows exposed)."""
    now = utcnow()
    today = today_ist()
    with system_session() as sdb:
        total_patients = int(
            sdb.scalar(select(func.count(Patient.id)).where(Patient.deleted_at.is_(None))) or 0
        )
        total_ashas = int(
            sdb.scalar(
                select(func.count(User.id)).where(User.role == "asha", User.status != "DEACTIVATED")
            )
            or 0
        )
        approved_doctors = int(
            sdb.scalar(
                select(func.count(DoctorProfile.user_id)).where(
                    DoctorProfile.verification_status == "APPROVED"
                )
            )
            or 0
        )
        pending_doctors = int(
            sdb.scalar(
                select(func.count(DoctorProfile.user_id)).where(
                    DoctorProfile.verification_status == "PENDING"
                )
            )
            or 0
        )
        active_grants = int(
            sdb.scalar(
                select(func.count(AccessGrant.id)).where(
                    AccessGrant.revoked_at.is_(None),
                    AccessGrant.starts_at <= now,
                    AccessGrant.expires_at >= now,
                )
            )
            or 0
        )
        open_referrals = int(
            sdb.scalar(
                select(func.count(Referral.id)).where(
                    Referral.deleted_at.is_(None),
                    Referral.status.notin_(["CLOSED", "CANCELLED"]),
                )
            )
            or 0
        )
        appointments_today = int(
            sdb.scalar(
                select(func.count(Appointment.id)).where(
                    Appointment.deleted_at.is_(None),
                    Appointment.status != "CANCELLED",
                    func.date(Appointment.slot_start) == today,
                )
            )
            or 0
        )
        vb = sdb.get(VoiceBudget, 1)
        used = float(vb.minutes_used_total) if vb else 0.0
        cap = float(vb.total_minutes_cap) if vb else settings.VOICE_TOTAL_MINUTES_CAP

    return AdminOverview(
        total_patients=total_patients,
        total_ashas=total_ashas,
        approved_doctors=approved_doctors,
        pending_doctors=pending_doctors,
        active_grants=active_grants,
        open_referrals=open_referrals,
        appointments_today=appointments_today,
        voice_minutes_used=used,
        voice_minutes_cap=cap,
    )


def _doctor_to_dto(db: Session, user: User, profile: DoctorProfile) -> DoctorApplication:
    fac_name = db.scalar(select(Facility.name).where(Facility.id == profile.facility_id))
    return DoctorApplication(
        user_id=user.id,
        public_code=user.public_code,
        full_name=user.full_name,
        email=user.email,
        phone_masked=mask_phone(user.phone),
        registration_number=profile.registration_number,
        council=profile.council,
        qualification=profile.qualification,
        specialization=profile.specialization,
        years_experience=profile.years_experience,
        languages=[cast(Lang, lang) for lang in profile.languages],
        practice_type=cast(PracticeType, profile.practice_type),
        facility_id=profile.facility_id,
        facility_name=fac_name,
        verification_status=cast(DoctorVerificationStatus, profile.verification_status),
        verified_at=profile.verified_at,
        decision_reason=profile.decision_reason,
        created_at=profile.created_at,
    )


def list_doctors(db: Session, *, status: str | None = None) -> list[DoctorApplication]:
    """List doctor applications, optionally filtered by verification status."""
    stmt = (
        select(User, DoctorProfile)
        .join(DoctorProfile, DoctorProfile.user_id == User.id)
        .order_by(DoctorProfile.created_at.desc())
    )
    if status:
        stmt = stmt.where(DoctorProfile.verification_status == status.strip().upper())
    rows = db.execute(stmt).all()
    return [_doctor_to_dto(db, u, dp) for u, dp in rows]


def decide_doctor(
    db: Session,
    actor: Actor,
    user_id: UUID,
    decision: LiteralDecision,
    reason: str,
) -> DoctorApplication:
    """Approve, reject, or suspend a doctor application."""
    user = db.get(User, user_id)
    profile = db.get(DoctorProfile, user_id)
    if user is None or profile is None or user.role != "doctor":
        raise NotFound("Doctor application not found.")

    profile.verification_status = decision
    profile.verified_by = actor.user_id
    profile.verified_at = utcnow()
    profile.decision_reason = reason.strip()

    if decision == "APPROVED" and not user.public_code:
        user.public_code = generate_public_code("DR")

    db.flush()
    audit_service.log(
        db,
        actor,
        f"DOCTOR_{decision}",
        "doctor_profile",
        str(user.id),
        metadata={"reason": profile.decision_reason},
    )
    notify_service.notify(
        db,
        user.id,
        f"Doctor application {decision.lower()}",
        f"Your doctor verification status is now {decision}: {profile.decision_reason}",
        "/doctor/status",
    )
    return _doctor_to_dto(db, user, profile)


LiteralDecision = str


def list_ashas(db: Session) -> list[AshaSummary]:
    """List all ASHA workers with assigned PHC and villages."""
    rows = db.execute(
        select(User, AshaProfile)
        .outerjoin(AshaProfile, AshaProfile.user_id == User.id)
        .where(User.role == "asha")
        .order_by(User.created_at.desc())
    ).all()

    out: list[AshaSummary] = []
    for user, profile in rows:
        fac_name: str | None = None
        if profile and profile.phc_facility_id:
            fac_name = db.scalar(
                select(Facility.name).where(Facility.id == profile.phc_facility_id)
            )
        villages = db.scalars(
            select(Village)
            .join(AshaVillage, AshaVillage.village_id == Village.id)
            .where(AshaVillage.asha_user_id == user.id)
            .order_by(Village.name)
        ).all()
        out.append(
            AshaSummary(
                user_id=user.id,
                public_code=user.public_code or "",
                full_name=user.full_name,
                status=cast(UserStatus, user.status),
                phone_masked=mask_phone(user.phone),
                phc_facility_id=profile.phc_facility_id if profile else None,
                phc_facility_name=fac_name,
                supervisor_name=profile.supervisor_name if profile else None,
                villages=[VillageSchema.model_validate(v) for v in villages],
                created_at=user.created_at,
            )
        )
    return out


def create_asha(db: Session, actor: Actor, body: AdminCreateAshaRequest) -> CredentialSlipSchema:
    """Create an ASHA account with generated ASHA ID and one-time temporary password."""
    facility = db.get(Facility, body.phc_facility_id)
    if facility is None:
        raise NotFound("PHC facility not found.")

    village_rows = db.scalars(select(Village).where(Village.id.in_(body.village_ids))).all()
    if len(village_rows) != len(set(body.village_ids)):
        raise ValidationErr("One or more village IDs are invalid.")

    asha_code = generate_asha_id()
    temp_pw = _generate_temp_password()
    user = User(
        role="asha",
        status="INVITED",
        public_code=asha_code,
        phone=normalize_phone(body.phone),
        password_hash=hash_password(temp_pw),
        full_name=body.full_name.strip(),
        must_change_password=True,
    )
    db.add(user)
    db.flush()

    db.add(UserPreference(user_id=user.id, preferred_language=body.preferred_language))
    db.add(
        AshaProfile(
            user_id=user.id,
            phc_facility_id=facility.id,
            supervisor_name=body.supervisor_name,
        )
    )
    for vid in set(body.village_ids):
        db.add(AshaVillage(asha_user_id=user.id, village_id=vid))
    db.flush()

    village_names = [v.name for v in village_rows]
    pdf_bytes = render_credential_slip_pdf(
        public_code=asha_code,
        full_name=user.full_name,
        temporary_password=temp_pw,
        villages=village_names,
        app_url=settings.APP_BASE_URL,
    )
    expires_at = utcnow() + timedelta(minutes=10)
    slip = CredentialSlip(
        user_id=user.id,
        issued_by=actor.user_id or user.id,
        pdf_bytes=pdf_bytes,
        expires_at=expires_at,
    )
    db.add(slip)
    db.flush()

    audit_service.log(
        db,
        actor,
        "ASHA_CREATED",
        "user",
        str(user.id),
        metadata={"public_code": asha_code, "village_count": len(village_names)},
    )
    return CredentialSlipSchema(
        slip_id=slip.id,
        user_id=user.id,
        public_code=asha_code,
        full_name=user.full_name,
        temporary_password=temp_pw,
        villages=village_names,
        pdf_url=f"/api/v1/admin/slips/{slip.id}.pdf",
        expires_at=expires_at,
    )


def reset_user_password(db: Session, actor: Actor, user_id: UUID) -> CredentialSlipSchema:
    """Reset a user's password to a temporary one and issue a credential slip."""
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("User not found.")

    temp_pw = _generate_temp_password()
    user.password_hash = hash_password(temp_pw)
    user.must_change_password = True
    user.token_version += 1
    user.failed_login_count = 0
    user.locked_until = None
    db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )

    village_names = list(
        db.scalars(
            select(Village.name)
            .join(AshaVillage, AshaVillage.village_id == Village.id)
            .where(AshaVillage.asha_user_id == user.id)
        ).all()
    )
    code_label = user.public_code or user.username or user.email or str(user.id)
    pdf_bytes = render_credential_slip_pdf(
        public_code=code_label,
        full_name=user.full_name,
        temporary_password=temp_pw,
        villages=village_names,
        app_url=settings.APP_BASE_URL,
    )
    expires_at = utcnow() + timedelta(minutes=10)
    slip = CredentialSlip(
        user_id=user.id,
        issued_by=actor.user_id or user.id,
        pdf_bytes=pdf_bytes,
        expires_at=expires_at,
    )
    db.add(slip)
    db.flush()
    audit_service.log(db, actor, "USER_PASSWORD_RESET", "user", str(user.id))
    return CredentialSlipSchema(
        slip_id=slip.id,
        user_id=user.id,
        public_code=code_label,
        full_name=user.full_name,
        temporary_password=temp_pw,
        villages=village_names,
        pdf_url=f"/api/v1/admin/slips/{slip.id}.pdf",
        expires_at=expires_at,
    )


def consume_credential_slip_pdf(db: Session, slip_id: UUID) -> bytes:
    """Serve a single-use 10-minute credential slip PDF and wipe stored bytes."""
    slip = db.get(CredentialSlip, slip_id)
    if (
        slip is None
        or slip.used_at is not None
        or slip.expires_at <= utcnow()
        or not slip.pdf_bytes
    ):
        raise NotFound("Credential slip not found or expired.")
    pdf_data = bytes(slip.pdf_bytes)
    slip.used_at = utcnow()
    slip.pdf_bytes = None
    db.flush()
    return pdf_data


def list_audit(
    db: Session,
    *,
    patient_id: UUID | None = None,
    actor_id: UUID | None = None,
    cursor: str | None = None,
    limit: int = 25,
) -> Page[AuditEntry]:
    """Return cursor-paginated audit log entries."""
    clamped = max(1, min(limit, 100))
    stmt = select(AuditLog)
    if patient_id is not None:
        stmt = stmt.where(AuditLog.patient_id == patient_id)
    if actor_id is not None:
        stmt = stmt.where(AuditLog.actor_user_id == actor_id)
    if cursor:
        try:
            cursor_id = UUID(cursor)
            cursor_row = db.get(AuditLog, cursor_id)
            if cursor_row is not None:
                stmt = stmt.where(
                    or_(
                        AuditLog.created_at < cursor_row.created_at,
                        and_(
                            AuditLog.created_at == cursor_row.created_at,
                            AuditLog.id < cursor_row.id,
                        ),
                    )
                )
        except ValueError as exc:
            raise ValidationErr("Invalid cursor.") from exc

    rows = db.scalars(
        stmt.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(clamped + 1)
    ).all()
    has_more = len(rows) > clamped
    page_rows = rows[:clamped]
    items = [
        AuditEntry(
            id=r.id,
            actor_user_id=r.actor_user_id,
            actor_name=r.actor_name,
            actor_role=cast(ActorRole, r.actor_role),
            action=r.action,
            entity_type=r.entity_type,
            entity_id=r.entity_id,
            patient_id=r.patient_id,
            request_id=r.request_id,
            metadata=dict(r.metadata_json),
            created_at=r.created_at,
        )
        for r in page_rows
    ]
    next_cursor = str(page_rows[-1].id) if has_more and page_rows else None
    return Page(items=items, next_cursor=next_cursor)
