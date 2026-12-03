"""Patient endpoints (A22-A27)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    CreatePatientRequest,
    Patient,
    PatientSummary,
    UpdatePatientRequest,
)
from app.db.session import get_db
from app.modules.patients import service

router = APIRouter(tags=["patients"])


@router.get("/me/patients", response_model=list[Patient])
def me_patients(
    actor: Actor = Depends(require_role("citizen")),
    db: Session = Depends(get_db),
) -> list[Patient]:
    """List citizen's own and dependent patients."""
    return service.list_my_patients(db, actor)


@router.post("/me/dependents", response_model=Patient)
def add_dependent(
    body: CreatePatientRequest,
    actor: Actor = Depends(require_role("citizen")),
    db: Session = Depends(get_db),
) -> Patient:
    """Register a dependent under the citizen's account."""
    return service.create_dependent(db, actor, body)


@router.get("/asha/patients", response_model=list[Patient])
def asha_patients(
    q: str | None = Query(default=None),
    village_id: UUID | None = Query(default=None),
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> list[Patient]:
    """List or search patients in ASHA's scope."""
    return service.list_asha_patients(db, actor, q=q, village_id=village_id)


@router.post("/patients", response_model=Patient)
def register_patient(
    body: CreatePatientRequest,
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> Patient:
    """Register a new patient by ASHA."""
    return service.create_asha_patient(db, actor, body)


@router.get("/patients/{patient_id}", response_model=Patient)
def get_patient(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Patient:
    """Get patient profile if in scope."""
    return service.get_patient(db, actor, patient_id)


@router.patch("/patients/{patient_id}", response_model=Patient)
def patch_patient(
    patient_id: UUID,
    body: UpdatePatientRequest,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Patient:
    """Update patient details if in scope."""
    return service.update_patient(db, actor, patient_id, body)


@router.get("/patients/{patient_id}/summary", response_model=PatientSummary)
def get_summary(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> PatientSummary:
    """Get role-shaped patient summary."""
    return service.get_patient_summary(db, actor, patient_id)
