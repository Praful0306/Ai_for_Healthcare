"""Pure table-driven channel policy implementing SPEC §11.2."""

from __future__ import annotations

from datetime import datetime, time
from typing import Literal

Channel = Literal["IN_APP", "PUSH", "VOICE", "ASHA_TASK"]

_VOICE_ELIGIBLE_KINDS = frozenset(
    {
        "APPT_CONFIRM",
        "APPT_REMINDER_24H",
        "APPT_BOOKING",
        "ASHA_VISIT_NOTICE",
        "MISSED_APPT_FOLLOWUP",
        "POST_REFERRAL_CHECK",
        "FOLLOW_UP_REMINDER",
        "REFERRAL_BOOKED",
    }
)


def _parse_hhmm(value: str, fallback: time) -> time:
    try:
        parts = value.strip().split(":")
        return time(hour=int(parts[0]), minute=int(parts[1]))
    except (ValueError, IndexError):
        return fallback


def is_within_hhmm_window(now_ist: datetime, start_hhmm: str, end_hhmm: str) -> bool:
    """Return True if local IST clock time is within [start, end]."""
    start_t = _parse_hhmm(start_hhmm, time(7, 0))
    end_t = _parse_hhmm(end_hhmm, time(21, 0))
    cur_t = now_ist.time().replace(tzinfo=None)
    if start_t <= end_t:
        return start_t <= cur_t <= end_t
    return cur_t >= start_t or cur_t <= end_t


def select_channels(
    *,
    job_kind: str,
    priority: int,
    allow_ai_calls: bool,
    has_phone: bool,
    has_smartphone: bool,
    notify_push: bool,
    has_push_subscription: bool,
    call_window_start: str,
    call_window_end: str,
    now_ist: datetime,
    quiet_hours_push: str = "07:00-21:00",
    quiet_hours_voice: str = "09:00-19:00",
    voice_enabled: bool = True,
    voice_budget_ok: bool = True,
    voice_active_call: bool = False,
    voice_after_passed: bool = False,
    asha_after_passed: bool = False,
    has_assigned_asha: bool = False,
    already_acked: bool = False,
) -> list[Channel]:
    """Decide delivery channels for a MessageJob per SPEC §11.2."""
    channels: list[Channel] = ["IN_APP"]

    push_start, push_end = (quiet_hours_push.split("-") + ["21:00"])[:2]
    if (
        notify_push
        and has_push_subscription
        and is_within_hhmm_window(now_ist, push_start, push_end)
    ):
        channels.append("PUSH")

    voice_start, voice_end = (quiet_hours_voice.split("-") + ["19:00"])[:2]
    voice_eligible = (
        job_kind in _VOICE_ELIGIBLE_KINDS
        and priority <= 2
        and allow_ai_calls
        and has_phone
        and ((not has_smartphone) or voice_after_passed)
        and is_within_hhmm_window(now_ist, call_window_start, call_window_end)
        and is_within_hhmm_window(now_ist, voice_start, voice_end)
        and voice_enabled
        and voice_budget_ok
        and not voice_active_call
    )
    if voice_eligible:
        channels.append("VOICE")

    if (
        not already_acked
        and has_assigned_asha
        and (
            asha_after_passed
            or (not has_smartphone and "VOICE" not in channels and "PUSH" not in channels)
        )
    ):
        channels.append("ASHA_TASK")

    return channels
