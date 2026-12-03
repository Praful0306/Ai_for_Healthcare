"""Referral endpoints (A40-A47)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    AccessGrant,
    CreateReferralRequest,
    Referral,
    ReferralPacket,
    RespondReferralRequest,
)
from app.db.session import get_db
from app.modules.referrals import service

router = APIRouter(tags=["referrals"])


@router.post("/referrals", response_model=Referral)
def post_referral(
    body: CreateReferralRequest,
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> Referral:
    """Create referral with frozen packet, referral access code, and event."""
    return service.create_referral(db, actor, body)


@router.get("/asha/referrals", response_model=list[Referral])
def asha_referrals(
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> list[Referral]:
    """List referrals created by the current ASHA."""
    return service.list_asha_referrals(db, actor)


@router.get("/doctor/referrals", response_model=list[Referral])
def doctor_referrals(
    status: str | None = Query(default=None),
    urgency: str | None = Query(default=None),
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Referral]:
    """List referrals directed to the doctor or their facility."""
    return service.list_doctor_referrals(db, actor, status=status, urgency=urgency)


@router.get("/referrals/{referral_id}", response_model=Referral)
def get_referral(
    referral_id: UUID,
    actor: Actor = Depends(require_role("asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Referral:
    """Get referral details."""
    return service.get_referral(db, actor, referral_id)


@router.get("/referrals/{referral_id}/packet", response_model=ReferralPacket)
def get_packet(
    referral_id: UUID,
    actor: Actor = Depends(require_role("asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> ReferralPacket:
    """Get frozen referral packet snapshot."""
    return service.get_referral_packet(db, actor, referral_id)


@router.post("/referrals/{referral_id}/acknowledge", response_model=Referral)
def acknowledge(
    referral_id: UUID,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Referral:
    """Acknowledge receipt of referral."""
    return service.acknowledge_referral(db, actor, referral_id)


@router.post("/referrals/{referral_id}/open-record", response_model=AccessGrant)
def open_record(
    referral_id: UUID,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> AccessGrant:
    """Redeem referral code to get a 24h AccessGrant."""
    return service.open_referral_record(db, actor, referral_id)


@router.post("/referrals/{referral_id}/respond", response_model=Referral)
def respond(
    referral_id: UUID,
    body: RespondReferralRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Referral:
    """Respond to referral with clinical advice and optional ASHA follow-up task."""
    return service.respond_referral(db, actor, referral_id, body)


@router.post("/referrals/{referral_id}/close", response_model=Referral)
def close(
    referral_id: UUID,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Referral:
    """Close a referral."""
    return service.close_referral(db, actor, referral_id)
