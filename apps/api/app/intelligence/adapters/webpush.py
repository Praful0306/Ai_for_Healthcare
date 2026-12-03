"""Web Push (VAPID) delivery adapter with safe dev/test simulation."""

from __future__ import annotations

import json
import logging

from pywebpush import WebPushException, webpush

from app.core.config import settings

logger = logging.getLogger(__name__)


def send_web_push(
    *,
    endpoint: str,
    p256dh: str,
    auth: str,
    title: str,
    body: str,
    link: str | None = None,
) -> tuple[bool, str | None]:
    """Send a Web Push notification. Never leaks PHI in push payload (SPEC §8.3)."""
    if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
        return True, "simulated-push"

    # SPEC §8.3: Push payloads contain generic alert text only, never patient PHI.
    payload = json.dumps(
        {
            "title": "Sahayak AI",
            "body": "You have a new health update. Open Sahayak AI to view details.",
            "url": link or "/",
        }
    )
    try:
        webpush(
            subscription_info={
                "endpoint": endpoint,
                "keys": {"p256dh": p256dh, "auth": auth},
            },
            data=payload,
            vapid_private_key=settings.VAPID_PRIVATE_KEY,
            vapid_claims={"sub": settings.VAPID_SUBJECT},
        )
        return True, "vapid-sent"
    except WebPushException as exc:
        logger.warning("WebPush delivery failed: %s", type(exc).__name__)
        return False, str(exc)
