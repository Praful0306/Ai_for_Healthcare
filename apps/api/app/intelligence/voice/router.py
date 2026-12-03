"""Voice router: B13 tools, B14 webhook, and B15-B17 admin voice centre."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import Ok, TestCallRequest, VoiceBudget, VoiceBudgetUpdate, VoiceCall
from app.db.b_models import VoiceCall as VoiceCallModel
from app.db.session import get_db, system_session
from app.intelligence.voice import budget as voice_budget
from app.intelligence.voice import calls as voice_calls

router = APIRouter(tags=["voice"])


class VoiceToolRequest(BaseModel):
    """Strict payload for OmniDimension voice tool calls (forbids patient_id/phone)."""

    model_config = ConfigDict(extra="forbid")

    call_token: str
    slot_ref: str | None = None
    danger_sign_text: str | None = None
    callback_time_text: str | None = None
    notes: str | None = None


class VoiceToolResponse(BaseModel):
    ok: bool
    message: str


@router.post("/voice/tools/{tool}", response_model=VoiceToolResponse)
def voice_tool_endpoint(
    tool: str,
    body: VoiceToolRequest,
    x_sahayak_voice_key: str = Header(default="", alias="X-Sahayak-Voice-Key"),
) -> VoiceToolResponse:
    """B13: Execute an authorized, idempotent voice tool call."""
    res = voice_calls.handle_tool_call(
        voice_key=x_sahayak_voice_key,
        tool=tool,
        body=body.model_dump(exclude_none=True),
    )
    return VoiceToolResponse(ok=bool(res.get("ok")), message=str(res.get("message", "")))


@router.post("/voice/webhook/{path_secret}", response_model=Ok)
def voice_webhook_endpoint(
    path_secret: str,
    payload: dict[str, Any],
) -> Ok:
    """B14: Receive, verify, deduplicate, and reconcile OmniDimension post-call webhook."""
    return voice_calls.handle_webhook(path_secret=path_secret, payload=payload)


@router.get("/admin/voice/summary", response_model=VoiceBudget)
def admin_voice_summary(
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> VoiceBudget:
    """B15a: Return current voice budget caps, usage, remaining minutes, and kill switch."""
    row = voice_budget.get_or_init_budget(db)
    return voice_budget.to_budget_dto(row)


@router.get("/admin/voice/calls", response_model=list[VoiceCall])
def admin_voice_calls(
    _actor: Actor = Depends(require_role("admin")),
) -> list[VoiceCall]:
    """B15b: List recent voice calls for admin voice centre."""
    with system_session() as sdb:
        rows = sdb.scalars(
            select(VoiceCallModel).order_by(VoiceCallModel.created_at.desc()).limit(100)
        ).all()
        return [voice_calls.to_voice_call_dto(r) for r in rows]


@router.patch("/admin/voice/budget", response_model=VoiceBudget)
def admin_update_voice_budget(
    body: VoiceBudgetUpdate,
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> VoiceBudget:
    """B16: Update voice budget caps or toggle kill switch."""
    return voice_budget.update_budget(db, body)


@router.post("/admin/voice/test-call", response_model=VoiceCall)
def admin_voice_test_call(
    body: TestCallRequest,
    _actor: Actor = Depends(require_role("admin")),
) -> VoiceCall:
    """B17: Dispatch a simulated or allow-listed live test call."""
    with system_session() as sdb:
        return voice_calls.run_admin_test_call(sdb, body)
