"""Clinical intelligence router: B1 (/meta) and B2 (/triage/assess)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import Meta, MetaFeatures, TriageInput, TriageResult
from app.core.config import settings
from app.db.session import get_db
from app.intelligence.clinical.llm_explain import explain_triage
from app.intelligence.public import evaluate_triage, rules_version

router = APIRouter(tags=["clinical"])


@router.get("/meta", response_model=Meta)
def get_meta() -> Meta:
    """Return public platform metadata, active ruleset version, and feature flags."""
    return Meta(
        app="Sahayak AI",
        version="2.0.0",
        rules_version=rules_version(),
        languages=["kn", "hi", "en"],
        features=MetaFeatures(
            google_login=bool(settings.GOOGLE_CLIENT_ID),
            turnstile=bool(settings.TURNSTILE_SECRET),
            voice_mode=settings.VOICE_MODE,
            ai_mode=settings.AI_MODE,
            push_enabled=bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY),
        ),
    )


@router.post("/triage/assess", response_model=TriageResult)
def assess_triage(
    body: TriageInput,
    actor: Actor = Depends(require_role("citizen", "asha", "doctor")),
    db: Session = Depends(get_db),
) -> TriageResult:
    """Run deterministic ICMR clinical rules triage (with optional online LLM explanation)."""
    if body.patient_id is not None:
        assert_can_read_patient(db, actor, body.patient_id)

    result = evaluate_triage(body)
    if actor.role == "citizen":
        result = result.model_copy(update={"asha_actions": [], "asha_kit_medicines": []})

    explanation = explain_triage(body, result)
    if explanation is not None:
        result = result.model_copy(update={"llm_explanation": explanation})

    return result
