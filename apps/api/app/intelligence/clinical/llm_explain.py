"""Optional online LLM triage explanation (never decides risk; 8s timeout)."""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.contracts.schemas import TriageInput, TriageLlmExplanation, TriageResult
from app.core.config import settings
from app.intelligence.clinical.rag import search_guidelines

logger = logging.getLogger(__name__)


class _LlmJsonPayload(BaseModel):
    explanation: str = Field(min_length=1, max_length=1200)
    questions_to_ask: list[str] = Field(default_factory=list, max_length=5)
    counselling_points: list[str] = Field(default_factory=list, max_length=5)


def _build_safe_prompt(inp: TriageInput, result: TriageResult) -> str:
    """Build a de-identified clinical explanation prompt (zero PII)."""
    query_terms = list(inp.symptoms) + [c.condition_id for c in result.conditions]
    chunks = search_guidelines(" ".join(query_terms), top_k=2)
    rag_text = "\n\n".join(c.content for c in chunks)
    payload = {
        "language": inp.language,
        "age_years": inp.age_years,
        "sex": inp.sex,
        "is_pregnant": inp.is_pregnant,
        "symptoms": inp.symptoms,
        "vitals": inp.vitals,
        "rules_output": {
            "risk": result.risk,
            "red_flags": result.red_flags,
            "conditions": [c.condition_id for c in result.conditions[:3]],
            "advice_text": result.advice_text,
        },
    }
    return (
        "You are a rural clinical decision-support explainer. Never change the risk level, "
        "never diagnose definitively, and never prescribe medications. Respond ONLY in strict JSON "
        'with keys: {"explanation": str, "questions_to_ask": str[], "counselling_points": str[]} '
        f"in language '{inp.language}'.\n\nGuidelines:\n{rag_text}\n\nCase:\n{json.dumps(payload)}"
    )


def _call_sarvam(prompt: str) -> tuple[str, str]:
    resp = httpx.post(
        "https://api.sarvam.ai/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {settings.SARVAM_API_KEY}",
            "Content-Type": "application/json",
        },
        json={
            "model": settings.SARVAM_LLM_MODEL,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.2,
            "max_tokens": 350,
        },
        timeout=8.0,
    )
    resp.raise_for_status()
    data: dict[str, Any] = resp.json()
    content = str(data["choices"][0]["message"]["content"])
    return content, settings.SARVAM_LLM_MODEL


def _call_gemini(prompt: str) -> tuple[str, str]:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
    )
    resp = httpx.post(
        url,
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
        },
        timeout=8.0,
    )
    resp.raise_for_status()
    data: dict[str, Any] = resp.json()
    content = str(data["candidates"][0]["content"]["parts"][0]["text"])
    return content, settings.GEMINI_MODEL


def explain_triage(inp: TriageInput, result: TriageResult) -> TriageLlmExplanation | None:
    """Return optional LLM explanation in live mode; None in simulate or on error/timeout."""
    if settings.AI_MODE != "live":
        return None
    if not settings.SARVAM_API_KEY and not settings.GEMINI_API_KEY:
        return None

    prompt = _build_safe_prompt(inp, result)
    raw_content: str | None = None
    model_used = ""

    if settings.SARVAM_API_KEY:
        try:
            raw_content, model_used = _call_sarvam(prompt)
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            logger.warning("Sarvam triage explain failed: %s", type(exc).__name__)

    if raw_content is None and settings.GEMINI_API_KEY:
        try:
            raw_content, model_used = _call_gemini(prompt)
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            logger.warning("Gemini triage explain failed: %s", type(exc).__name__)

    if raw_content is None:
        return None

    try:
        cleaned = (
            raw_content.strip().removeprefix("```json").removeprefix("```").removesuffix("```")
        )
        parsed = _LlmJsonPayload.model_validate_json(cleaned.strip())
    except (ValidationError, ValueError) as exc:
        logger.warning("LLM triage explain validation failed: %s", type(exc).__name__)
        return None

    return TriageLlmExplanation(
        explanation=parsed.explanation,
        questions_to_ask=parsed.questions_to_ask,
        counselling_points=parsed.counselling_points,
        model=model_used,
    )
