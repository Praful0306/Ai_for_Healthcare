"""Sarvam AI STT (saaras:v3), TTS (bulbul:v3), and LLM (sarvam-105b) adapters."""

from __future__ import annotations

import base64
import logging
from typing import Any

import httpx

from app.contracts.schemas import Lang
from app.core.config import settings
from app.core.errors import ProviderUnavailable

logger = logging.getLogger(__name__)

_BCP47_LANG: dict[Lang, str] = {
    "kn": "kn-IN",
    "hi": "hi-IN",
    "en": "en-IN",
}


def transcribe_audio(audio_bytes: bytes, *, language: Lang, filename: str = "audio.webm") -> str:
    """Transcribe speech to text using Sarvam saaras:v3."""
    if not settings.SARVAM_API_KEY:
        raise ProviderUnavailable("Sarvam API key not configured.")
    try:
        resp = httpx.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": settings.SARVAM_API_KEY},
            data={
                "model": settings.SARVAM_STT_MODEL,
                "language_code": _BCP47_LANG.get(language, "kn-IN"),
            },
            files={"file": (filename, audio_bytes, "audio/webm")},
            timeout=15.0,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        return str(data.get("transcript", "")).strip()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Sarvam STT failed: %s", type(exc).__name__)
        raise ProviderUnavailable("Speech transcription failed.") from exc


def synthesize_speech(text: str, *, language: Lang, gender_pref: str = "female") -> bytes:
    """Synthesize reply text into MP3 audio bytes using Sarvam bulbul:v3."""
    if not settings.SARVAM_API_KEY:
        raise ProviderUnavailable("Sarvam API key not configured.")
    speaker = "meera" if gender_pref != "male" else "arvind"
    try:
        resp = httpx.post(
            "https://api.sarvam.ai/text-to-speech",
            headers={
                "api-subscription-key": settings.SARVAM_API_KEY,
                "Content-Type": "application/json",
            },
            json={
                "inputs": [text[:500]],
                "target_language_code": _BCP47_LANG.get(language, "en-IN"),
                "speaker": speaker,
                "model": settings.SARVAM_TTS_MODEL,
                "audio_format": "mp3",
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        audios = data.get("audios") or []
        if not audios:
            raise ProviderUnavailable("Sarvam TTS returned empty audio.")
        return base64.b64decode(str(audios[0]))
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Sarvam TTS failed: %s", type(exc).__name__)
        raise ProviderUnavailable("Speech synthesis failed.") from exc


def generate_chat_reply(*, system_prompt: str, user_prompt: str) -> str:
    """Generate a concise safe health education response via Sarvam-105B."""
    if not settings.SARVAM_API_KEY:
        raise ProviderUnavailable("Sarvam API key not configured.")
    try:
        resp = httpx.post(
            "https://api.sarvam.ai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.SARVAM_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.SARVAM_LLM_MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0.3,
                "max_tokens": 250,
            },
            timeout=10.0,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        return str(data["choices"][0]["message"]["content"]).strip()
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
        logger.warning("Sarvam LLM failed: %s", type(exc).__name__)
        raise ProviderUnavailable("Assistant LLM failed.") from exc
