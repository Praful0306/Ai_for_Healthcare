"""Gemini fallback LLM adapter for assistant answers."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import ProviderUnavailable

logger = logging.getLogger(__name__)


def generate_chat_reply(*, system_prompt: str, user_prompt: str) -> str:
    """Generate a concise safe health education response via Gemini."""
    if not settings.GEMINI_API_KEY:
        raise ProviderUnavailable("Gemini API key not configured.")
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
    )
    try:
        resp = httpx.post(
            url,
            json={
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"parts": [{"text": user_prompt}]}],
                "generationConfig": {"temperature": 0.3, "maxOutputTokens": 250},
            },
            timeout=10.0,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        return str(data["candidates"][0]["content"]["parts"][0]["text"]).strip()
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
        logger.warning("Gemini LLM failed: %s", type(exc).__name__)
        raise ProviderUnavailable("Fallback LLM failed.") from exc
