"""OmniDimension outbound voice call HTTP adapter."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import ProviderUnavailable

logger = logging.getLogger(__name__)

_LANG_NAME: dict[str, list[str]] = {
    "kn": ["Kannada", "English"],
    "hi": ["Hindi", "English"],
    "en": ["English"],
}


def dispatch_live_call(
    *,
    to_number: str,
    language: str,
    call_context: dict[str, Any],
    metadata: dict[str, Any],
) -> tuple[str, str]:
    """Dispatch a live outbound call via OmniDimension API.

    Returns (omnidim_request_id, omnidim_call_id).
    """
    if not settings.OMNIDIM_API_KEY or not settings.OMNIDIM_AGENT_ID:
        raise ProviderUnavailable("OmniDimension credentials are not configured.")

    webhook_url = (
        f"{settings.APP_BASE_URL.rstrip('/')}/api/v1/voice/webhook/"
        f"{settings.VOICE_WEBHOOK_PATH_SECRET}"
    )

    payload: dict[str, Any] = {
        "agent_id": settings.OMNIDIM_AGENT_ID,
        "to_number": to_number,
        "call_context": call_context,
        "metadata": metadata,
        "__languages": _LANG_NAME.get(language, ["English"]),
        "__post_call_actions": {
            "webhook": {
                "url": webhook_url,
                "extracted_variables": [
                    "outcome",
                    "danger_sign_text",
                    "callback_time_text",
                    "language_used",
                ],
                "trigger_call_statuses": [
                    "completed",
                    "voicemail_detected",
                    "failed",
                    "no-answer",
                    "busy",
                    "canceled",
                ],
            }
        },
    }
    if settings.OMNIDIM_FROM_NUMBER_ID:
        payload["from_number_id"] = settings.OMNIDIM_FROM_NUMBER_ID

    try:
        resp = httpx.post(
            "https://backend.omnidim.io/api/v1/calls/dispatch",
            headers={
                "Authorization": f"Bearer {settings.OMNIDIM_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=15.0,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        req_id = str(data.get("request_id") or data.get("id") or "")
        call_id = str(data.get("call_id") or req_id)
        return req_id, call_id
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("OmniDimension dispatch failed: %s", type(exc).__name__)
        raise ProviderUnavailable("Failed to dispatch voice call.") from exc
