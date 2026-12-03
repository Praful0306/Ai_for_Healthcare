"""Doctor application, dashboard, review queue, and ASHA contact services."""

from __future__ import annotations

from typing import cast
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.redaction import redact_triage_for_role
from app.contracts.schemas import (
    AccessGrant as AccessGrantSchema,
)
from app.contracts.schemas import (
    AccessGrantVia,
    Appointment,
    AshaRef,
    DoctorApplication,
    DoctorApplicationRequest,
    DoctorDashboard,
    DoctorVerificationStatus,
    Lang,
    PracticeType,
)
from app.contracts.schemas import (
    TriageAssessment as TriageAssessmentSchema,
)
from app.core.errors import Conflict, NotFound
from app.core.logging import mask_phone
from app.core.time import utcnow
from app.modules.access.models import AccessGrant
from app.modules.auth.models import AshaVillage, DoctorProfile, User
from app.modules.encounters.models import TriageAssessment
from app.modules.facilities.models import Facility, Village
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral
from app.modules.referrals.service import referral_to_dto


def _to_application_dto(db: Session, user: User, profile: DoctorProfile) -> DoctorApplication:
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


def get_my_application(db: Session, actor: Actor) -> DoctorApplication:
    """Return the authenticated doctor's verification application."""
    if actor.user_id is None:
        raise NotFound("Doctor application not found.")
    user = db.get(User, actor.user_id)
    profile = db.get(DoctorProfile, actor.user_id)
    if user is None or profile is None:
        raise NotFound("Doctor application not found.")
    return _to_application_dto(db, user, profile)


def submit_application(
    db: Session, actor: Actor, body: DoctorApplicationRequest
) -> DoctorApplication:
    """Create or update a doctor's verification application in PENDING state."""
    if actor.user_id is None:
        raise NotFound("User not found.")
    user = db.get(User, actor.user_id)
    if user is None:
        raise NotFound("User not found.")

    facility = db.get(Facility, body.facility_id)
    if facility is None:
        raise NotFound("Facility not found.")

    dup = db.scalar(
        select(DoctorProfile.user_id).where(
            DoctorProfile.registration_number == body.registration_number.strip(),
            DoctorProfile.council == body.council.strip(),
            DoctorProfile.user_id != actor.user_id,
        )
    )
    if dup is not None:
        raise Conflict("Registration number and council already submitted by another doctor.")

    profile = db.get(DoctorProfile, actor.user_id)
    if profile is None:
        profile = DoctorProfile(
            user_id=actor.user_id,
            registration_number=body.registration_number.strip(),
            council=body.council.strip(),
            qualification=body.qualification.strip(),
            specialization=body.specialization.strip(),
            years_experience=body.years_experience,
            languages=list(body.languages),
            practice_type=body.practice_type,
            facility_id=body.facility_id,
            verification_status="PENDING",
            document_file_ids=list(body.document_file_ids),
        )
        db.add(profile)
    else:
        profile.registration_number = body.registration_number.strip()
        profile.council = body.council.strip()
        profile.qualification = body.qualification.strip()
        profile.specialization = body.specialization.strip()
        profile.years_experience = body.years_experience
        profile.languages = list(body.languages)
        profile.practice_type = body.practice_type
        profile.facility_id = body.facility_id
        profile.document_file_ids = list(body.document_file_ids)
        profile.verification_status = "PENDING"
        profile.decision_reason = None
        profile.verified_by = None
        profile.verified_at = None

    db.flush()
    return _to_application_dto(db, user, profile)


def _safe_todays_appointments(db: Session, actor: Actor) -> list[Appointment]:
    from app.modules.appointments import service as appt_service

    return appt_service.list_for_doctor_today(db, actor)


def _active_grants_for_doctor(db: Session, doctor_user_id: UUID) -> list[AccessGrantSchema]:
    now = utcnow()
    rows = db.scalars(
        select(AccessGrant)
        .where(
            AccessGrant.doctor_user_id == doctor_user_id,
            AccessGrant.revoked_at.is_(None),
            AccessGrant.starts_at <= now,
            AccessGrant.expires_at >= now,
        )
        .order_by(AccessGrant.expires_at.asc())
    ).all()
    doc = db.get(User, doctor_user_id)
    doc_profile = db.get(DoctorProfile, doctor_user_id)
    fac_name = (
        db.scalar(select(Facility.name).where(Facility.id == doc_profile.facility_id))
        if doc_profile
        else None
    )
    out: list[AccessGrantSchema] = []
    for g in rows:
        p = db.get(Patient, g.patient_id)
        out.append(
            AccessGrantSchema(
                id=g.id,
                patient_id=g.patient_id,
                patient_name=p.full_name if p else None,
                patient_health_id=p.health_id if p else None,
                doctor_user_id=g.doctor_user_id,
                doctor_name=doc.full_name if doc else None,
                facility_name=fac_name,
                via=cast(AccessGrantVia, g.via),
                starts_at=g.starts_at,
                expires_at=g.expires_at,
                revoked_at=g.revoked_at,
                reason=g.reason,
            )
        )
    return out


def get_review_queue(db: Session, actor: Actor) -> list[TriageAssessmentSchema]:
    """Return PENDING HIGH/EMERGENCY triage assessments for accessible patients."""
    if actor.user_id is None:
        return []
    rows = db.scalars(
        select(TriageAssessment)
        .where(
            TriageAssessment.review_status == "PENDING",
            TriageAssessment.deleted_at.is_(None),
        )
        .order_by(TriageAssessment.created_at.desc())
        .limit(50)
    ).all()
    out: list[TriageAssessmentSchema] = []
    for t in rows:
        p = db.get(Patient, t.patient_id)
        out.append(
            redact_triage_for_role(
                t,
                patient_name=p.full_name if p else None,
                patient_health_id=p.health_id if p else None,
                actor_role="doctor",
            )
        )
    return out


def get_dashboard(db: Session, actor: Actor) -> DoctorDashboard:
    """Assemble approved doctor dashboard."""
    if actor.user_id is None:
        return DoctorDashboard()
    profile = db.get(DoctorProfile, actor.user_id)
    if profile is None:
        return DoctorDashboard()

    ref_rows = db.scalars(
        select(Referral)
        .where(
            Referral.deleted_at.is_(None),
            Referral.status.notin_(["CLOSED", "CANCELLED"]),
            or_(
                Referral.to_doctor_id == actor.user_id,
                and_(
                    Referral.to_doctor_id.is_(None),
                    Referral.to_facility_id == profile.facility_id,
                ),
            ),
        )
        .order_by(Referral.created_at.desc())
        .limit(20)
    ).all()

    grants = _active_grants_for_doctor(db, actor.user_id)
    reviews = get_review_queue(db, actor)
    return DoctorDashboard(
        todays_appointments=_safe_todays_appointments(db, actor),
        open_referrals=[referral_to_dto(db, r) for r in ref_rows],
        pending_reviews_count=len(reviews),
        active_grants=grants,
    )


def list_linked_ashas(db: Session, actor: Actor) -> list[AshaRef]:
    """List ASHAs linked to patients with active grants or open referrals to this doctor."""
    if actor.user_id is None:
        return []
    profile = db.get(DoctorProfile, actor.user_id)
    now = utcnow()
    grant_patient_ids = list(
        db.scalars(
            select(AccessGrant.patient_id).where(
                AccessGrant.doctor_user_id == actor.user_id,
                AccessGrant.revoked_at.is_(None),
                AccessGrant.starts_at <= now,
                AccessGrant.expires_at >= now,
            )
        ).all()
    )

    ref_stmt = select(Referral).where(Referral.deleted_at.is_(None))
    if profile is not None:
        ref_stmt = ref_stmt.where(
            or_(
                Referral.to_doctor_id == actor.user_id,
                and_(
                    Referral.to_doctor_id.is_(None),
                    Referral.to_facility_id == profile.facility_id,
                ),
            )
        )
    else:
        ref_stmt = ref_stmt.where(Referral.to_doctor_id == actor.user_id)

    refs = db.scalars(ref_stmt).all()
    asha_ids: set[UUID] = {r.from_user_id for r in refs}

    if grant_patient_ids:
        p_rows = db.scalars(select(Patient).where(Patient.id.in_(grant_patient_ids))).all()
        for p in p_rows:
            if p.assigned_asha_user_id:
                asha_ids.add(p.assigned_asha_user_id)
            elif p.registered_by:
                asha_ids.add(p.registered_by)

    if not asha_ids:
        return []

    users = db.scalars(
        select(User).where(User.id.in_(asha_ids), User.role == "asha").order_by(User.full_name)
    ).all()
    out: list[AshaRef] = []
    for u in users:
        v_names = list(
            db.scalars(
                select(Village.name)
                .join(AshaVillage, AshaVillage.village_id == Village.id)
                .where(AshaVillage.asha_user_id == u.id)
                .order_by(Village.name)
            ).all()
        )
        out.append(
            AshaRef(
                user_id=u.id,
                public_code=u.public_code or "",
                full_name=u.full_name,
                phone_masked=mask_phone(u.phone),
                villages=v_names,
            )
        )
    return out
