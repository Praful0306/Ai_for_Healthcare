"""Consultation endpoints (A51, A52)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    Consultation,
    ConsultationAshaView,
    CreateConsultationRequest,
)
from app.db.session import get_db
from app.modules.consultations import service

router = APIRouter(tags=["consultations"])


@router.post("/consultations", response_model=Consultation)
def post_consultation(
    body: CreateConsultationRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Consultation:
    """Sign a new consultation and prescription."""
    return service.create_consultation(db, actor, body)


@router.get(
    "/patients/{patient_id}/consultations",
    response_model=list[Consultation | ConsultationAshaView],
)
def get_patient_consultations(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Consultation | ConsultationAshaView]:
    """List consultations for an accessible patient (redacted for ASHA)."""
    return service.list_patient_consultations(db, actor, patient_id)
