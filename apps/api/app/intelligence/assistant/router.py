"""Multilingual assistant API router: B20 turn, B21 confirm, B22 audio."""

from __future__ import annotations

from typing import cast
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor, get_actor, require_role
from app.authz.policies import can_read_patient
from app.contracts.schemas import (
    AssistantConfirmResponse,
    AssistantTextTurn,
    AssistantTurnResponse,
    Lang,
)
from app.core.errors import NotFound, ValidationErr
from app.db.b_models import AssistantTurn
from app.db.session import get_db
from app.intelligence.assistant import intents, tts_cache

router = APIRouter(tags=["assistant"])


@router.post("/assistant/turn", response_model=AssistantTurnResponse)
async def assistant_turn(
    request: Request,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> AssistantTurnResponse:
    """B20: Handle JSON text turn OR multipart audio turn for citizen/ASHA assistant."""
    content_type = request.headers.get("content-type", "").lower()
    if "multipart/form-data" in content_type:
        form = await request.form()
        audio_field = form.get("audio")
        raw_patient = form.get("patient_id")
        raw_lang = form.get("language")
        raw_text = form.get("text")

        pid: UUID | None = None
        if isinstance(raw_patient, str) and raw_patient.strip():
            try:
                pid = UUID(raw_patient.strip())
            except ValueError as exc:
                raise ValidationErr("Invalid patient_id UUID.") from exc

        lang: Lang | None = (
            cast(Lang, raw_lang)
            if isinstance(raw_lang, str) and raw_lang in ("kn", "hi", "en")
            else None
        )

        audio_bytes: bytes | None = None
        filename = "audio.webm"
        if isinstance(audio_field, UploadFile) or hasattr(audio_field, "read"):
            upload = cast(UploadFile, audio_field)
            audio_bytes = await upload.read()
            filename = upload.filename or "audio.webm"

        text_val = raw_text if isinstance(raw_text, str) else None
        return intents.handle_turn(
            db,
            actor,
            text=text_val,
            audio_bytes=audio_bytes,
            filename=filename,
            patient_id=pid,
            language=lang,
        )

    try:
        raw_json = await request.json()
    except ValueError as exc:
        raise ValidationErr("Invalid JSON request body.") from exc
    body = AssistantTextTurn.model_validate(raw_json)
    return intents.handle_turn(
        db,
        actor,
        text=body.text,
        patient_id=body.patient_id,
        language=body.language,
    )


@router.post("/assistant/confirm/{action_id}", response_model=AssistantConfirmResponse)
def assistant_confirm(
    action_id: UUID,
    actor: Actor = Depends(require_role("citizen", "asha")),
    db: Session = Depends(get_db),
) -> AssistantConfirmResponse:
    """B21: Execute a pending assistant write action after user confirmation."""
    return intents.confirm_action(db, actor, action_id)


@router.get("/assistant/audio/{file_id}")
def assistant_audio(
    file_id: UUID,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Response:
    """B22: Serve cached TTS audio after verifying owner/patient read authorization."""
    turn = db.scalar(select(AssistantTurn).where(AssistantTurn.audio_file_id == file_id))
    if turn is None:
        raise NotFound("Audio file not found.")

    is_owner = actor.user_id is not None and turn.user_id == actor.user_id
    can_patient = turn.patient_id is not None and can_read_patient(db, actor, turn.patient_id)
    if not (is_owner or can_patient):
        raise NotFound("Audio file not found.")

    data = tts_cache.load_audio_bytes(db, file_id)
    if data is None:
        raise NotFound("Audio file not found.")

    return Response(content=data, media_type="audio/mpeg")
