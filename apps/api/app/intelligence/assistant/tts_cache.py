"""TTS synthesis cache backed by tts_cache table and object storage."""

from __future__ import annotations

import hashlib
import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.contracts.schemas import Lang
from app.core.config import settings
from app.core.errors import ProviderUnavailable
from app.core.ids import new_uuid
from app.db.b_models import TtsCache
from app.intelligence.adapters import sarvam as sarvam_adapter
from app.intelligence.adapters import storage
from app.intelligence.adapters.simulators import ai_sim

logger = logging.getLogger(__name__)


def get_or_synthesize_audio(
    db: Session,
    *,
    text: str,
    language: Lang,
    gender_pref: str = "female",
) -> UUID | None:
    """Return cached or newly synthesized MP3 file_id, or None on provider failure."""
    voice = f"{settings.SARVAM_TTS_MODEL}:{gender_pref}"
    cache_key = hashlib.sha256(f"{text}|{language}|{voice}".encode()).hexdigest()

    existing = db.scalar(select(TtsCache).where(TtsCache.cache_key == cache_key))
    if existing is not None and storage.get_bytes(existing.s3_key) is not None:
        return existing.file_id

    if settings.AI_MODE == "simulate" or not settings.SARVAM_API_KEY:
        audio_bytes = ai_sim.simulate_tts(text, language=language)
    else:
        try:
            audio_bytes = sarvam_adapter.synthesize_speech(
                text, language=language, gender_pref=gender_pref
            )
        except ProviderUnavailable:
            logger.warning("TTS synthesis unavailable; falling back to text-only reply")
            return None

    file_id = existing.file_id if existing is not None else new_uuid()
    s3_key = f"tts/{file_id}.mp3"
    storage.put_bytes(s3_key, audio_bytes, content_type="audio/mpeg")

    if existing is None:
        db.add(
            TtsCache(
                cache_key=cache_key,
                language=language,
                voice=voice[:32],
                file_id=file_id,
                s3_key=s3_key,
            )
        )
        db.flush()

    return file_id


def load_audio_bytes(db: Session, file_id: UUID) -> bytes | None:
    """Load cached TTS MP3 bytes for a given file_id."""
    row = db.scalar(select(TtsCache).where(TtsCache.file_id == file_id))
    if row is None:
        return None
    return storage.get_bytes(row.s3_key)
