"""OmniDimension call simulator executing real tool and signed webhook pipelines."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from app.core.config import settings
from app.db.b_models import VoiceCall as VoiceCallModel
from app.db.session import system_session


def run_simulated_call(
    *,
    call_id: UUID,
    raw_token: str,
    metadata: dict[str, Any],
    scenario: str = "CONFIRM",
) -> None:
    """Execute the real voice tool + webhook pipeline for a simulated call scenario."""
    from app.intelligence.voice.calls import handle_tool_call, handle_webhook

    with system_session() as sdb:
        call = sdb.get(VoiceCallModel, call_id)
        if call is None:
            return
        has_appt = call.appointment_id is not None
        slot_options = list(call.slot_options or [])
        call_type = call.call_type

    ext_call_id = f"sim-{call_id}"
    sc = scenario.upper()

    if sc == "NO_WEBHOOK":
        # Simulate missing webhook: leave status DISPATCHED for 30-min sweeper.
        return

    if sc == "NO_ANSWER":
        handle_webhook(
            path_secret=settings.VOICE_WEBHOOK_PATH_SECRET,
            payload={
                "call_id": ext_call_id,
                "status": "no-answer",
                "duration_sec": 0,
                "summary": "Simulated call: no answer.",
                "extracted_variables": {"outcome": "NO_DECISION"},
                "metadata": metadata,
            },
        )
        return

    if sc == "WRONG_PERSON":
        handle_webhook(
            path_secret=settings.VOICE_WEBHOOK_PATH_SECRET,
            payload={
                "call_id": ext_call_id,
                "status": "completed",
                "duration_sec": 18,
                "summary": "Wrong person answered; call ended politely without sharing PHI.",
                "extracted_variables": {"outcome": "WRONG_PERSON"},
                "metadata": metadata,
            },
        )
        return

    if sc == "DANGER_SIGN":
        handle_tool_call(
            voice_key=settings.VOICE_TOOL_KEY,
            tool="report_danger_sign",
            body={
                "call_token": raw_token,
                "danger_sign_text": "Simulated severe headache and breathlessness",
            },
        )
        handle_webhook(
            path_secret=settings.VOICE_WEBHOOK_PATH_SECRET,
            payload={
                "call_id": ext_call_id,
                "status": "completed",
                "duration_sec": 42,
                "summary": "Patient reported danger sign; advised calling 108.",
                "extracted_variables": {
                    "outcome": "DANGER_SIGN",
                    "danger_sign_text": "Severe headache and breathlessness",
                },
                "metadata": metadata,
            },
        )
        return

    if sc == "RESCHEDULE":
        if has_appt and slot_options:
            handle_tool_call(
                voice_key=settings.VOICE_TOOL_KEY,
                tool="reschedule_appointment",
                body={
                    "call_token": raw_token,
                    "slot_ref": str(slot_options[0]["slot_ref"]),
                },
            )
        handle_webhook(
            path_secret=settings.VOICE_WEBHOOK_PATH_SECRET,
            payload={
                "call_id": ext_call_id,
                "status": "completed",
                "duration_sec": 48,
                "summary": "Simulated call: appointment reschedule requested.",
                "extracted_variables": {"outcome": "RESCHEDULED"},
                "metadata": metadata,
            },
        )
        return

    # Default CONFIRM scenario
    if call_type in ("APPT_CONFIRM", "APPT_REMINDER") and has_appt:
        handle_tool_call(
            voice_key=settings.VOICE_TOOL_KEY,
            tool="confirm_appointment",
            body={"call_token": raw_token},
        )
        outcome = "CONFIRMED"
    elif call_type in ("APPT_BOOKING", "MISSED_APPT_FOLLOWUP") and slot_options:
        handle_tool_call(
            voice_key=settings.VOICE_TOOL_KEY,
            tool="book_slot",
            body={"call_token": raw_token, "slot_ref": str(slot_options[0]["slot_ref"])},
        )
        outcome = "BOOKED"
    else:
        outcome = "CONFIRMED"

    handle_webhook(
        path_secret=settings.VOICE_WEBHOOK_PATH_SECRET,
        payload={
            "call_id": ext_call_id,
            "status": "simulated",
            "duration_sec": 35,
            "summary": f"Simulated {call_type} completed at {datetime.now().isoformat()}.",
            "extracted_variables": {"outcome": outcome},
            "metadata": metadata,
        },
    )
