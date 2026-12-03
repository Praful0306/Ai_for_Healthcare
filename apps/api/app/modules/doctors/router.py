"""Doctor application, dashboard, review queue, and ASHA contact endpoints (A13, A48, A49, A56)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    AshaRef,
    DoctorApplication,
    DoctorApplicationRequest,
    DoctorDashboard,
    TriageAssessment,
)
from app.db.session import get_db
from app.modules.doctors import service

router = APIRouter(prefix="/doctor", tags=["doctor"])


@router.get("/application", response_model=DoctorApplication)
def get_application(
    actor: Actor = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
) -> DoctorApplication:
    """Return current doctor's verification application."""
    return service.get_my_application(db, actor)


@router.post("/application", response_model=DoctorApplication)
def post_application(
    body: DoctorApplicationRequest,
    actor: Actor = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
) -> DoctorApplication:
    """Submit or update doctor verification application."""
    return service.submit_application(db, actor, body)


@router.get("/dashboard", response_model=DoctorDashboard)
def dashboard(
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> DoctorDashboard:
    """Return approved doctor's dashboard overview."""
    return service.get_dashboard(db, actor)


@router.get("/review-queue", response_model=list[TriageAssessment])
def review_queue(
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[TriageAssessment]:
    """List pending HIGH/EMERGENCY triage assessments in doctor scope."""
    return service.get_review_queue(db, actor)


@router.get("/ashas", response_model=list[AshaRef])
def doctor_ashas(
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[AshaRef]:
    """List ASHAs linked to patients with active grants or referrals."""
    return service.list_linked_ashas(db, actor)
