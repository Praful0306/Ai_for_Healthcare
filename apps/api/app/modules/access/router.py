"""Access codes, grants, break-glass, and access log endpoints (A32-A39)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    AccessCodeCreated,
    AccessCodeCreateRequest,
    AccessCodeInfo,
    AccessGrant,
    AccessLogEntry,
    BreakGlassRequest,
    RedeemRequest,
)
from app.core.ratelimit import limiter
from app.db.session import get_db
from app.modules.access import service

router = APIRouter(tags=["access"])


@router.post("/access-codes", response_model=AccessCodeCreated)
@limiter.limit("20/day")
def create_code(
    request: Request,
    body: AccessCodeCreateRequest,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> AccessCodeCreated:
    """Generate a single-use 24h patient access code."""
    return service.create_access_code(db, actor, body)


@router.get("/patients/{patient_id}/access-codes", response_model=list[AccessCodeInfo])
def list_codes(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> list[AccessCodeInfo]:
    """List patient's access codes."""
    return service.list_patient_codes(db, actor, patient_id)


@router.post("/access-codes/{code_id}/revoke", response_model=AccessCodeInfo)
def revoke_code(
    code_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> AccessCodeInfo:
    """Revoke an unused access code."""
    return service.revoke_access_code(db, actor, code_id)


@router.post("/doctor/access/redeem", response_model=AccessGrant)
def redeem_code(
    body: RedeemRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> AccessGrant:
    """Redeem a patient access code for a 24h grant."""
    return service.redeem_access_code(db, actor, body)


@router.get("/doctor/grants", response_model=list[AccessGrant])
def doctor_grants(
    actor: Actor = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
) -> list[AccessGrant]:
    """List active 24h grants for the authenticated doctor."""
    return service.list_doctor_grants(db, actor)


@router.post("/patients/{patient_id}/grants/{grant_id}/revoke", response_model=AccessGrant)
def revoke_grant(
    patient_id: UUID,
    grant_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> AccessGrant:
    """Revoke an active grant on a patient's record."""
    return service.revoke_patient_grant(db, actor, patient_id, grant_id)


@router.get("/patients/{patient_id}/access-log", response_model=list[AccessLogEntry])
def access_log(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> list[AccessLogEntry]:
    """Return patient's access audit history."""
    return service.list_patient_access_log(db, actor, patient_id)


@router.post("/doctor/access/break-glass", response_model=AccessGrant)
def break_glass_access(
    body: BreakGlassRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> AccessGrant:
    """Emergency break-glass 24h access by Health ID."""
    return service.break_glass(db, actor, body)
