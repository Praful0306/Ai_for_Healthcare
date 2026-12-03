"""Referrals, frozen packets, open-record grants, and doctor responses."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import cast
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import (
    AccessGrant as AccessGrantSchema,
)
from app.contracts.schemas import (
    AccessGrantVia,
    CreateReferralRequest,
    ReasonCategory,
    ReferralPacketContent,
    ReferralStatus,
    RespondReferralRequest,
    Urgency,
)
from app.contracts.schemas import (
    Referral as ReferralSchema,
)
from app.contracts.schemas import (
    ReferralPacket as ReferralPacketSchema,
)
from app.core.errors import NotFound, ValidationErr
from app.core.ids import generate_access_code
from app.core.time import today_ist, utcnow
from app.db.b_models import Appointment
from app.db.session import system_session
from app.modules.access.models import AccessCode, AccessGrant
from app.modules.audit import service as audit_service
from app.modules.auth.models import DoctorProfile, User
from app.modules.events import service as events_service
from app.modules.facilities.models import Facility
from app.modules.notifications import service as notify_service
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral, ReferralPacket
from app.modules.referrals.packet_builder import build_packet_content
from app.modules.tasks import service as tasks_service


def attach_appointment(db: Session, referral_id: UUID, appointment_id: UUID) -> None:
    """Link an auto-booked appointment to a referral and transition status to BOOKED."""
    referral = db.scalar(
        select(Referral).where(Referral.id == referral_id, Referral.deleted_at.is_(None))
    )
    if referral is None:
        raise NotFound("Referral not found.")
    referral.appointment_id = appointment_id
    if referral.status == "CREATED":
        referral.status = "BOOKED"
    db.flush()


def get_referral_routing(db: Session, referral_id: UUID) -> tuple[UUID, UUID | None, Urgency, UUID]:
    """Return (facility_id, to_doctor_id, urgency, patient_id) for referral automation."""
    referral = db.scalar(
        select(Referral).where(Referral.id == referral_id, Referral.deleted_at.is_(None))
    )
    if referral is None:
        raise NotFound("Referral not found.")
    return (
        referral.to_facility_id,
        referral.to_doctor_id,
        cast(Urgency, referral.urgency),
        referral.patient_id,
    )


def referral_to_dto(db: Session, row: Referral) -> ReferralSchema:
    """Convert Referral ORM row to Referral contract schema."""
    patient = db.get(Patient, row.patient_id)
    asha = db.get(User, row.from_user_id)
    facility = db.get(Facility, row.to_facility_id)
    doctor = db.get(User, row.to_doctor_id) if row.to_doctor_id else None
    slot_start: datetime | None = None
    if row.appointment_id is not None:
        slot_start = db.scalar(
            select(Appointment.slot_start).where(Appointment.id == row.appointment_id)
        )

    return ReferralSchema(
        id=row.id,
        patient_id=row.patient_id,
        patient_name=patient.full_name if patient else "Unknown",
        patient_health_id=patient.health_id if patient else "",
        triage_id=row.triage_id,
        from_user_id=row.from_user_id,
        from_asha_name=asha.full_name if asha else "ASHA",
        to_facility_id=row.to_facility_id,
        to_facility_name=facility.name if facility else "",
        to_doctor_id=row.to_doctor_id,
        to_doctor_name=doctor.full_name if doctor else None,
        urgency=cast(Urgency, row.urgency),
        reason_category=cast(ReasonCategory, row.reason_category),
        reason_text=row.reason_text,
        status=cast(ReferralStatus, row.status),
        appointment_id=row.appointment_id,
        appointment_slot_start=slot_start,
        doctor_response=row.doctor_response,
        advice_for_asha=row.advice_for_asha,
        created_at=row.created_at,
        acknowledged_at=row.acknowledged_at,
        responded_at=row.responded_at,
        closed_at=row.closed_at,
    )


def create_referral(db: Session, actor: Actor, body: CreateReferralRequest) -> ReferralSchema:
    """Atomically create referral, freeze packet, issue REFERRAL code, and emit event."""
    if not body.consent_confirmed:
        raise ValidationErr("Patient consent confirmation is required to create a referral.")
    assert_can_read_patient(db, actor, body.patient_id)
    if actor.user_id is None:
        raise ValidationErr("User ID required.")

    patient = db.get(Patient, body.patient_id)
    asha_user = db.get(User, actor.user_id)
    facility = db.get(Facility, body.to_facility_id)
    if patient is None or asha_user is None:
        raise NotFound("Patient not found.")
    if facility is None:
        raise NotFound("Destination facility not found.")
    if body.to_doctor_id is not None:
        dp = db.get(DoctorProfile, body.to_doctor_id)
        if dp is None or dp.verification_status != "APPROVED":
            raise NotFound("Destination doctor not found or not approved.")

    now = utcnow()
    _, code_hash = generate_access_code()
    access_code = AccessCode(
        patient_id=patient.id,
        code_hash=code_hash,
        created_by=actor.user_id,
        restricted_doctor_id=body.to_doctor_id,
        restricted_facility_id=body.to_facility_id,
        purpose="REFERRAL",
        redeem_by=now + timedelta(days=7),
    )
    db.add(access_code)
    db.flush()

    referral = Referral(
        patient_id=patient.id,
        triage_id=body.triage_id,
        from_user_id=actor.user_id,
        to_facility_id=body.to_facility_id,
        to_doctor_id=body.to_doctor_id,
        urgency=body.urgency,
        reason_category=body.reason_category,
        reason_text=body.reason_text.strip(),
        status="CREATED",
        access_code_id=access_code.id,
        created_by=actor.user_id,
    )
    db.add(referral)
    db.flush()

    packet_json = build_packet_content(
        db,
        patient=patient,
        asha_user=asha_user,
        triage_id=body.triage_id,
        urgency=body.urgency,
        reason_category=body.reason_category,
        reason_text=body.reason_text.strip(),
    )
    db.add(
        ReferralPacket(
            referral_id=referral.id,
            patient_id=patient.id,
            content=packet_json,
        )
    )
    events_service.emit(db, "REFERRAL_CREATED", {"referral_id": str(referral.id)})
    audit_service.log(
        db,
        actor,
        "REFERRAL_CREATED",
        "referral",
        str(referral.id),
        patient_id=patient.id,
        metadata={"urgency": body.urgency, "facility_id": str(facility.id)},
    )
    return referral_to_dto(db, referral)


def list_asha_referrals(db: Session, actor: Actor) -> list[ReferralSchema]:
    """List referrals created by the authenticated ASHA."""
    if actor.user_id is None:
        return []
    rows = db.scalars(
        select(Referral)
        .where(Referral.from_user_id == actor.user_id, Referral.deleted_at.is_(None))
        .order_by(Referral.created_at.desc())
        .limit(100)
    ).all()
    return [referral_to_dto(db, r) for r in rows]


def _assert_doctor_receives(db: Session, actor: Actor, referral: Referral) -> None:
    if actor.user_id is None:
        raise NotFound("Referral not found.")
    profile = db.get(DoctorProfile, actor.user_id)
    if profile is None or profile.verification_status != "APPROVED":
        raise NotFound("Referral not found.")
    if referral.to_doctor_id == actor.user_id:
        return
    if referral.to_doctor_id is None and referral.to_facility_id == profile.facility_id:
        return
    raise NotFound("Referral not found.")


def list_doctor_referrals(
    db: Session,
    actor: Actor,
    *,
    status: str | None = None,
    urgency: str | None = None,
) -> list[ReferralSchema]:
    """List referrals directed to this approved doctor or their facility."""
    if actor.user_id is None:
        return []
    profile = db.get(DoctorProfile, actor.user_id)
    if profile is None:
        return []
    stmt = select(Referral).where(
        Referral.deleted_at.is_(None),
        or_(
            Referral.to_doctor_id == actor.user_id,
            and_(
                Referral.to_doctor_id.is_(None),
                Referral.to_facility_id == profile.facility_id,
            ),
        ),
    )
    if status:
        stmt = stmt.where(Referral.status == status.strip().upper())
    if urgency:
        stmt = stmt.where(Referral.urgency == urgency.strip().upper())
    rows = db.scalars(stmt.order_by(Referral.created_at.desc()).limit(100)).all()
    return [referral_to_dto(db, r) for r in rows]


def _load_accessible_referral(db: Session, actor: Actor, referral_id: UUID) -> Referral:
    row = db.scalar(
        select(Referral).where(Referral.id == referral_id, Referral.deleted_at.is_(None))
    )
    if row is None:
        raise NotFound("Referral not found.")
    if actor.role == "asha":
        if row.from_user_id != actor.user_id:
            raise NotFound("Referral not found.")
        return row
    if actor.role == "doctor":
        _assert_doctor_receives(db, actor, row)
        return row
    raise NotFound("Referral not found.")


def get_referral(db: Session, actor: Actor, referral_id: UUID) -> ReferralSchema:
    """Get a single referral for creating ASHA or receiving doctor."""
    row = _load_accessible_referral(db, actor, referral_id)
    return referral_to_dto(db, row)


def get_referral_packet(db: Session, actor: Actor, referral_id: UUID) -> ReferralPacketSchema:
    """Get frozen referral packet snapshot."""
    row = _load_accessible_referral(db, actor, referral_id)
    packet = db.scalar(select(ReferralPacket).where(ReferralPacket.referral_id == row.id))
    if packet is None:
        raise NotFound("Referral packet not found.")
    return ReferralPacketSchema(
        referral_id=packet.referral_id,
        content=ReferralPacketContent.model_validate(packet.content),
        pdf_url=None,
        created_at=packet.created_at,
    )


def acknowledge_referral(db: Session, actor: Actor, referral_id: UUID) -> ReferralSchema:
    """Acknowledge receipt of a referral as the receiving doctor."""
    row = _load_accessible_referral(db, actor, referral_id)
    if row.acknowledged_at is None:
        row.acknowledged_at = utcnow()
    if row.status in ("CREATED", "BOOKED"):
        row.status = "ACKNOWLEDGED"
    row.version += 1
    db.flush()
    audit_service.log(
        db, actor, "REFERRAL_ACKNOWLEDGED", "referral", str(row.id), patient_id=row.patient_id
    )
    return referral_to_dto(db, row)


def open_referral_record(db: Session, actor: Actor, referral_id: UUID) -> AccessGrantSchema:
    """Redeem the referral's access code into a 24h AccessGrant for receiving doctor."""
    row = _load_accessible_referral(db, actor, referral_id)
    if actor.user_id is None:
        raise NotFound("Referral not found.")

    now = utcnow()
    with system_session() as sdb:
        existing = sdb.scalar(
            select(AccessGrant).where(
                AccessGrant.patient_id == row.patient_id,
                AccessGrant.doctor_user_id == actor.user_id,
                AccessGrant.revoked_at.is_(None),
                AccessGrant.starts_at <= now,
                AccessGrant.expires_at >= now,
            )
        )
        if existing is None:
            if row.access_code_id is not None:
                code_row = sdb.get(AccessCode, row.access_code_id)
                if code_row is not None and code_row.redeemed_at is None:
                    code_row.redeemed_at = now
                    code_row.redeemed_by = actor.user_id
            existing = AccessGrant(
                patient_id=row.patient_id,
                doctor_user_id=actor.user_id,
                via="REFERRAL_CODE",
                source_id=row.access_code_id or row.id,
                starts_at=now,
                expires_at=now + timedelta(hours=24),
            )
            sdb.add(existing)
            sdb.flush()
            events_service.emit(sdb, "ACCESS_GRANT_CREATED", {"grant_id": str(existing.id)})
            audit_service.log(
                sdb,
                actor,
                "ACCESS_GRANT_CREATED",
                "access_grant",
                str(existing.id),
                patient_id=row.patient_id,
                metadata={"via": "REFERRAL_CODE", "referral_id": str(row.id)},
            )
            patient = sdb.get(Patient, row.patient_id)
            doc = sdb.get(User, actor.user_id)
            if patient and patient.owner_user_id:
                doc_name = doc.full_name if doc else "Doctor"
                notify_service.notify(
                    sdb,
                    patient.owner_user_id,
                    "Record access granted",
                    f"Dr. {doc_name} opened your referral record for 24 hours.",
                    "/c/share",
                )
            if patient and patient.assigned_asha_user_id:
                doc_name = doc.full_name if doc else "Doctor"
                notify_service.notify(
                    sdb,
                    patient.assigned_asha_user_id,
                    "Referral record opened",
                    f"Dr. {doc_name} opened {patient.full_name}'s record.",
                    f"/a/referrals/{row.id}",
                )

        p = sdb.get(Patient, existing.patient_id)
        d = sdb.get(User, existing.doctor_user_id)
        dp = sdb.get(DoctorProfile, existing.doctor_user_id)
        fac = sdb.scalar(select(Facility.name).where(Facility.id == dp.facility_id)) if dp else None
        return AccessGrantSchema(
            id=existing.id,
            patient_id=existing.patient_id,
            patient_name=p.full_name if p else None,
            patient_health_id=p.health_id if p else None,
            doctor_user_id=existing.doctor_user_id,
            doctor_name=d.full_name if d else None,
            facility_name=fac,
            via=cast(AccessGrantVia, existing.via),
            starts_at=existing.starts_at,
            expires_at=existing.expires_at,
            revoked_at=existing.revoked_at,
            reason=existing.reason,
        )


def respond_referral(
    db: Session, actor: Actor, referral_id: UUID, body: RespondReferralRequest
) -> ReferralSchema:
    """Record doctor's response/advice, optionally create ASHA follow-up task, emit event."""
    row = _load_accessible_referral(db, actor, referral_id)
    now = utcnow()
    row.doctor_response = body.doctor_response.strip()
    row.advice_for_asha = body.advice_for_asha.strip() if body.advice_for_asha else None
    row.responded_at = now
    if row.acknowledged_at is None:
        row.acknowledged_at = now
    row.status = "SEEN"
    row.version += 1
    db.flush()

    if body.follow_up_in_days is not None:
        patient = db.get(Patient, row.patient_id)
        p_name = patient.full_name if patient else "patient"
        tasks_service.create_task(
            db,
            assignee_user_id=row.from_user_id,
            patient_id=row.patient_id,
            type="FOLLOW_UP",
            title=f"Follow up with {p_name}: {row.advice_for_asha or row.doctor_response[:80]}",
            due_date=today_ist() + timedelta(days=body.follow_up_in_days),
            priority=1 if row.urgency == "EMERGENCY" else 2,
            source="DOCTOR",
            source_ref=f"referral_respond:{row.id}",
        )

    events_service.emit(db, "REFERRAL_RESPONDED", {"referral_id": str(row.id)})
    audit_service.log(
        db, actor, "REFERRAL_RESPONDED", "referral", str(row.id), patient_id=row.patient_id
    )
    return referral_to_dto(db, row)


def close_referral(db: Session, actor: Actor, referral_id: UUID) -> ReferralSchema:
    """Close a referral as the receiving doctor."""
    row = _load_accessible_referral(db, actor, referral_id)
    row.status = "CLOSED"
    row.closed_at = utcnow()
    row.version += 1
    db.flush()
    audit_service.log(
        db, actor, "REFERRAL_CLOSED", "referral", str(row.id), patient_id=row.patient_id
    )
    return referral_to_dto(db, row)
