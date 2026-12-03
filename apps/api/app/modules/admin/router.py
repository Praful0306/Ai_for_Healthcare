"""Admin endpoints (A14-A21)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    AdminCreateAshaRequest,
    AdminOverview,
    AshaSummary,
    AuditEntry,
    CredentialSlip,
    DecisionRequest,
    DoctorApplication,
    Page,
)
from app.db.session import get_db
from app.modules.admin import service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/overview", response_model=AdminOverview)
def overview(
    _actor: Actor = Depends(require_role("admin")),
) -> AdminOverview:
    """Return aggregate platform KPIs for admin overview."""
    return service.get_overview()


@router.get("/doctors", response_model=list[DoctorApplication])
def list_doctors(
    status: str | None = Query(default=None),
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> list[DoctorApplication]:
    """List doctor verification applications."""
    return service.list_doctors(db, status=status)


@router.post("/doctors/{user_id}/approve", response_model=DoctorApplication)
def approve_doctor(
    user_id: UUID,
    body: DecisionRequest,
    actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> DoctorApplication:
    """Approve a pending doctor application."""
    return service.decide_doctor(db, actor, user_id, "APPROVED", body.reason)


@router.post("/doctors/{user_id}/reject", response_model=DoctorApplication)
def reject_doctor(
    user_id: UUID,
    body: DecisionRequest,
    actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> DoctorApplication:
    """Reject a doctor application."""
    return service.decide_doctor(db, actor, user_id, "REJECTED", body.reason)


@router.post("/doctors/{user_id}/suspend", response_model=DoctorApplication)
def suspend_doctor(
    user_id: UUID,
    body: DecisionRequest,
    actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> DoctorApplication:
    """Suspend a doctor account."""
    return service.decide_doctor(db, actor, user_id, "SUSPENDED", body.reason)


@router.get("/ashas", response_model=list[AshaSummary])
def list_ashas(
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> list[AshaSummary]:
    """List ASHA workers."""
    return service.list_ashas(db)


@router.post("/ashas", response_model=CredentialSlip)
def create_asha(
    body: AdminCreateAshaRequest,
    actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> CredentialSlip:
    """Create an ASHA worker account and one-time credential slip."""
    return service.create_asha(db, actor, body)


@router.post("/users/{user_id}/reset-password", response_model=CredentialSlip)
def reset_password(
    user_id: UUID,
    actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> CredentialSlip:
    """Reset a user's password and issue a one-time credential slip."""
    return service.reset_user_password(db, actor, user_id)


@router.get("/slips/{slip_id}.pdf")
def download_slip_pdf(
    slip_id: UUID,
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Response:
    """Download single-use 10-minute credential slip PDF."""
    pdf_data = service.consume_credential_slip_pdf(db, slip_id)
    return Response(
        content=pdf_data,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="credential-slip.pdf"'},
    )


@router.get("/audit", response_model=Page[AuditEntry])
def audit_log(
    patient_id: UUID | None = Query(default=None),
    actor_id: UUID | None = Query(default=None),
    cursor: str | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Page[AuditEntry]:
    """Query cursor-paginated audit logs."""
    return service.list_audit(
        db, patient_id=patient_id, actor_id=actor_id, cursor=cursor, limit=limit
    )
