"""Encounters, observations, triage review, and ASHA Today endpoints (A28-A31, A50)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import (
    AshaToday,
    CreateEncounterRequest,
    Encounter,
    Observation,
    ObservationInput,
    ReviewRequest,
    TriageAssessment,
)
from app.db.session import get_db
from app.modules.encounters import service

router = APIRouter(tags=["encounters"])


@router.get("/patients/{patient_id}/observations", response_model=list[Observation])
def get_observations(
    patient_id: UUID,
    code: str | None = Query(default=None),
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Observation]:
    """List observations for an accessible patient."""
    return service.list_observations(db, actor, patient_id, code=code)


@router.post("/patients/{patient_id}/observations", response_model=list[Observation])
def post_observations(
    patient_id: UUID,
    body: list[ObservationInput],
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Observation]:
    """Record observations for a patient."""
    return service.record_observations(db, actor, patient_id, body)


@router.post("/encounters", response_model=Encounter)
def post_encounter(
    body: CreateEncounterRequest,
    actor: Actor = Depends(require_role("asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Encounter:
    """Create encounter, record observations, and run clinical triage."""
    return service.create_encounter(db, actor, body)


@router.get("/patients/{patient_id}/encounters", response_model=list[Encounter])
def get_encounters(
    patient_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> list[Encounter]:
    """List encounters for an accessible patient."""
    return service.list_encounters(db, actor, patient_id)


@router.get("/asha/today", response_model=AshaToday)
def asha_today(
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> AshaToday:
    """Get ASHA Today worklist and summary."""
    return service.get_asha_today(db, actor)


@router.post("/triage/{triage_id}/review", response_model=TriageAssessment)
def review_triage(
    triage_id: UUID,
    body: ReviewRequest,
    actor: Actor = Depends(require_role("doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> TriageAssessment:
    """Review a triage assessment (requires active grant on patient)."""
    return service.review_triage(db, actor, triage_id, body)
