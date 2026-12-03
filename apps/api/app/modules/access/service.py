"""Patient access codes, 24h grants, break-glass, and access log services."""

from __future__ import annotations

from datetime import timedelta
from typing import cast
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import (
    AccessCodeCreated,
    AccessCodeCreateRequest,
    AccessCodeInfo,
    AccessCodePurpose,
    AccessGrantVia,
    AccessLogEntry,
    ActorRole,
    BreakGlassRequest,
    RedeemRequest,
)
from app.contracts.schemas import (
    AccessGrant as AccessGrantSchema,
)
from app.core.errors import (
    AccessCodeInvalid,
    AccessCodeRateLimited,
    NotFound,
    ValidationErr,
)
from app.core.ids import generate_access_code, hash_access_code, normalize_code
from app.core.time import utcnow
from app.db.session import system_session
from app.modules.access.models import AccessCode, AccessGrant
from app.modules.audit import service as audit_service
from app.modules.audit.models import AuditLog
from app.modules.auth.models import DoctorProfile, User
from app.modules.events import service as events_service
from app.modules.facilities.models import Facility
from app.modules.notifications import service as notify_service
from app.modules.patients.models import Patient


def create_access_code(
    db: Session, actor: Actor, body: AccessCodeCreateRequest
) -> AccessCodeCreated:
    """Generate a single-use 8-char access code (SHA-256 hash stored, 24h redeem_by)."""
    assert_can_read_patient(db, actor, body.patient_id)
    if actor.user_id is None:
        raise ValidationErr("User ID required.")

    raw_code, code_hash = generate_access_code()
    redeem_by = utcnow() + timedelta(hours=24)
    row = AccessCode(
        patient_id=body.patient_id,
        code_hash=code_hash,
        created_by=actor.user_id,
        restricted_doctor_id=body.restricted_doctor_id,
        restricted_facility_id=body.restricted_facility_id,
        purpose="GENERAL",
        redeem_by=redeem_by,
    )
    db.add(row)
    db.flush()

    audit_service.log(
        db,
        actor,
        "ACCESS_CODE_CREATED",
        "access_code",
        str(row.id),
        patient_id=body.patient_id,
    )
    return AccessCodeCreated(
        id=row.id,
        patient_id=row.patient_id,
        code=raw_code,
        qr_payload=f"sahayak:access:{raw_code}",
        redeem_by=redeem_by,
        purpose="GENERAL",
    )


def list_patient_codes(db: Session, actor: Actor, patient_id: UUID) -> list[AccessCodeInfo]:
    """List access codes created for an accessible patient."""
    assert_can_read_patient(db, actor, patient_id)
    rows = db.scalars(
        select(AccessCode)
        .where(AccessCode.patient_id == patient_id)
        .order_by(AccessCode.created_at.desc())
        .limit(50)
    ).all()
    return [
        AccessCodeInfo(
            id=r.id,
            patient_id=r.patient_id,
            purpose=cast(AccessCodePurpose, r.purpose),
            restricted_doctor_id=r.restricted_doctor_id,
            restricted_facility_id=r.restricted_facility_id,
            redeem_by=r.redeem_by,
            redeemed_at=r.redeemed_at,
            revoked_at=r.revoked_at,
            created_at=r.created_at,
        )
        for r in rows
    ]


def revoke_access_code(db: Session, actor: Actor, code_id: UUID) -> AccessCodeInfo:
    """Revoke an access code (creator or citizen owner)."""
    row = db.get(AccessCode, code_id)
    if row is None:
        raise NotFound("Access code not found.")
    assert_can_read_patient(db, actor, row.patient_id)
    if row.revoked_at is None:
        row.revoked_at = utcnow()
        db.flush()
    audit_service.log(
        db,
        actor,
        "ACCESS_CODE_REVOKED",
        "access_code",
        str(row.id),
        patient_id=row.patient_id,
    )
    return AccessCodeInfo(
        id=row.id,
        patient_id=row.patient_id,
        purpose=cast(AccessCodePurpose, row.purpose),
        restricted_doctor_id=row.restricted_doctor_id,
        restricted_facility_id=row.restricted_facility_id,
        redeem_by=row.redeem_by,
        redeemed_at=row.redeemed_at,
        revoked_at=row.revoked_at,
        created_at=row.created_at,
    )


def _record_failed_redeem(actor: Actor) -> None:
    """Persist failed access code attempt outside the rolled-back request transaction."""
    with system_session() as sdb:
        audit_service.log(
            sdb,
            actor,
            "ACCESS_CODE_REDEEM_FAILED",
            "access_code",
            None,
        )


def _grant_to_dto(
    db: Session, grant: AccessGrant, patient: Patient | None = None
) -> AccessGrantSchema:
    p = patient or db.get(Patient, grant.patient_id)
    doc = db.get(User, grant.doctor_user_id)
    dp = db.get(DoctorProfile, grant.doctor_user_id)
    fac_name = (
        db.scalar(select(Facility.name).where(Facility.id == dp.facility_id))
        if dp is not None
        else None
    )
    return AccessGrantSchema(
        id=grant.id,
        patient_id=grant.patient_id,
        patient_name=p.full_name if p else None,
        patient_health_id=p.health_id if p else None,
        doctor_user_id=grant.doctor_user_id,
        doctor_name=doc.full_name if doc else None,
        facility_name=fac_name,
        via=cast(AccessGrantVia, grant.via),
        starts_at=grant.starts_at,
        expires_at=grant.expires_at,
        revoked_at=grant.revoked_at,
        reason=grant.reason,
    )


def _notify_grant_created(db: Session, patient: Patient, doctor_name: str) -> None:
    if patient.owner_user_id is not None:
        notify_service.notify(
            db,
            patient.owner_user_id,
            "Record access granted",
            f"Dr. {doctor_name} opened your health records for 24 hours.",
            "/c/share",
        )
    if patient.assigned_asha_user_id is not None:
        notify_service.notify(
            db,
            patient.assigned_asha_user_id,
            "Patient record opened",
            f"Dr. {doctor_name} opened {patient.full_name}'s records for 24 hours.",
            f"/a/patients/{patient.id}",
        )


def redeem_access_code(db: Session, actor: Actor, body: RedeemRequest) -> AccessGrantSchema:
    """Redeem an 8-char access code as an APPROVED doctor for a 24-hour grant."""
    if actor.user_id is None:
        raise AccessCodeInvalid()

    now = utcnow()
    one_hour_ago = now - timedelta(hours=1)
    failed_count = int(
        db.scalar(
            select(func.count(AuditLog.id)).where(
                AuditLog.actor_user_id == actor.user_id,
                AuditLog.action == "ACCESS_CODE_REDEEM_FAILED",
                AuditLog.created_at >= one_hour_ago,
            )
        )
        or 0
    )
    if failed_count >= 5:
        raise AccessCodeRateLimited()

    code_hash = hash_access_code(body.code)
    with system_session() as sdb:
        code_row = sdb.scalar(select(AccessCode).where(AccessCode.code_hash == code_hash))
        doc_profile = sdb.get(DoctorProfile, actor.user_id)
        doc_user = sdb.get(User, actor.user_id)

        valid = (
            code_row is not None
            and code_row.redeemed_at is None
            and code_row.revoked_at is None
            and code_row.redeem_by > now
            and (
                code_row.restricted_doctor_id is None
                or code_row.restricted_doctor_id == actor.user_id
            )
            and (
                code_row.restricted_facility_id is None
                or (
                    doc_profile is not None
                    and code_row.restricted_facility_id == doc_profile.facility_id
                )
            )
        )
        if not valid or code_row is None:
            _record_failed_redeem(actor)
            raise AccessCodeInvalid()

        code_row.redeemed_at = now
        code_row.redeemed_by = actor.user_id
        via: AccessGrantVia = "REFERRAL_CODE" if code_row.purpose == "REFERRAL" else "CODE"
        grant = AccessGrant(
            patient_id=code_row.patient_id,
            doctor_user_id=actor.user_id,
            via=via,
            source_id=code_row.id,
            starts_at=now,
            expires_at=now + timedelta(hours=24),
        )
        sdb.add(grant)
        sdb.flush()

        patient = sdb.get(Patient, code_row.patient_id)
        if patient is not None:
            _notify_grant_created(sdb, patient, doc_user.full_name if doc_user else "Doctor")

        events_service.emit(sdb, "ACCESS_GRANT_CREATED", {"grant_id": str(grant.id)})
        audit_service.log(
            sdb,
            actor,
            "ACCESS_GRANT_CREATED",
            "access_grant",
            str(grant.id),
            patient_id=grant.patient_id,
            metadata={"via": via},
        )
        return _grant_to_dto(sdb, grant, patient=patient)


def list_doctor_grants(db: Session, actor: Actor) -> list[AccessGrantSchema]:
    """List active 24h access grants for the authenticated doctor."""
    if actor.user_id is None:
        return []
    now = utcnow()
    rows = db.scalars(
        select(AccessGrant)
        .where(
            AccessGrant.doctor_user_id == actor.user_id,
            AccessGrant.revoked_at.is_(None),
            AccessGrant.starts_at <= now,
            AccessGrant.expires_at >= now,
        )
        .order_by(AccessGrant.expires_at.asc())
    ).all()
    return [_grant_to_dto(db, g) for g in rows]


def revoke_patient_grant(
    db: Session, actor: Actor, patient_id: UUID, grant_id: UUID
) -> AccessGrantSchema:
    """Revoke an active access grant for a patient."""
    assert_can_read_patient(db, actor, patient_id)
    grant = db.scalar(
        select(AccessGrant).where(AccessGrant.id == grant_id, AccessGrant.patient_id == patient_id)
    )
    if grant is None:
        raise NotFound("Access grant not found.")
    if grant.revoked_at is None:
        grant.revoked_at = utcnow()
        db.flush()
    audit_service.log(
        db,
        actor,
        "ACCESS_GRANT_REVOKED",
        "access_grant",
        str(grant.id),
        patient_id=patient_id,
    )
    return _grant_to_dto(db, grant)


def list_patient_access_log(db: Session, actor: Actor, patient_id: UUID) -> list[AccessLogEntry]:
    """Return who accessed the patient's record and when."""
    assert_can_read_patient(db, actor, patient_id)
    rows = db.scalars(
        select(AuditLog)
        .where(
            AuditLog.patient_id == patient_id,
            AuditLog.action.in_(
                [
                    "PATIENT_VIEW",
                    "ACCESS_GRANT_CREATED",
                    "ACCESS_GRANT_REVOKED",
                    "BREAK_GLASS_ACCESS",
                    "CONSULTATION_SIGNED",
                    "ENCOUNTER_CREATED",
                ]
            ),
        )
        .order_by(AuditLog.created_at.desc())
        .limit(100)
    ).all()
    return [
        AccessLogEntry(
            id=r.id,
            actor_name=r.actor_name or r.actor_role,
            actor_role=cast(ActorRole, r.actor_role),
            action=r.action,
            via=str(r.metadata_json.get("via")) if r.metadata_json.get("via") else None,
            occurred_at=r.created_at,
        )
        for r in rows
    ]


def break_glass(db: Session, actor: Actor, body: BreakGlassRequest) -> AccessGrantSchema:
    """Emergency break-glass 24h access by Health ID with mandatory reason and audit."""
    if actor.user_id is None:
        raise NotFound("Patient not found.")
    norm = normalize_code(body.health_id)
    formatted = f"{norm[:2]}-{norm[2:6]}-{norm[6:]}" if len(norm) == 10 else body.health_id.strip()

    now = utcnow()
    with system_session() as sdb:
        patient = sdb.scalar(
            select(Patient).where(
                Patient.health_id == formatted,
                Patient.deleted_at.is_(None),
            )
        )
        if patient is None:
            raise NotFound("Patient not found.")

        grant = AccessGrant(
            patient_id=patient.id,
            doctor_user_id=actor.user_id,
            via="BREAK_GLASS",
            starts_at=now,
            expires_at=now + timedelta(hours=24),
            reason=body.reason.strip(),
        )
        sdb.add(grant)
        sdb.flush()

        doc = sdb.get(User, actor.user_id)
        _notify_grant_created(sdb, patient, doc.full_name if doc else "Doctor")
        events_service.emit(sdb, "ACCESS_GRANT_CREATED", {"grant_id": str(grant.id)})
        audit_service.log(
            sdb,
            actor,
            "BREAK_GLASS_ACCESS",
            "access_grant",
            str(grant.id),
            patient_id=patient.id,
            metadata={"via": "BREAK_GLASS", "reason": body.reason.strip()},
        )
        return _grant_to_dto(sdb, grant, patient=patient)
