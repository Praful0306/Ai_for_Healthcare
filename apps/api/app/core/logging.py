"""JSON structured logging, request ID middleware, and PII masking."""

from __future__ import annotations

import json
import logging
import re
import uuid
from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

request_id_var: ContextVar[str] = ContextVar("request_id", default="")

_SENSITIVE_KEYS = frozenset(
    {"password", "password_hash", "token", "access_token", "refresh_token", "code", "secret"}
)


def get_request_id() -> str:
    """Return the active request ID or a fallback value."""
    return request_id_var.get() or "no-request-id"


def mask_phone(phone: str | None) -> str | None:
    """Mask a phone number leaving only first 2 and last 2 digits (e.g. 98******21)."""
    if phone is None:
        return None
    digits = re.sub(r"\D", "", phone)
    if len(digits) >= 10:
        local = digits[-10:]
        return f"{local[:2]}******{local[-2:]}"
    if len(digits) >= 4:
        return f"{digits[:2]}{'*' * (len(digits) - 4)}{digits[-2:]}"
    return "****" if digits else None


def redact_dict(data: dict[str, Any]) -> dict[str, Any]:
    """Return a shallow copy of data with sensitive fields redacted."""
    out: dict[str, Any] = {}
    for key, value in data.items():
        if key.lower() in _SENSITIVE_KEYS:
            out[key] = "[REDACTED]"
        elif "phone" in key.lower() and isinstance(value, str):
            out[key] = mask_phone(value)
        else:
            out[key] = value
    return out


class JsonFormatter(logging.Formatter):
    """Structured JSON log formatter attaching request_id."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": get_request_id(),
        }
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    """Configure root logger with structured JSON output."""
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Bind X-Request-ID per HTTP request and return it on the response."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        token = request_id_var.set(req_id)
        try:
            response = await call_next(request)
        finally:
            request_id_var.reset(token)
        response.headers["X-Request-ID"] = req_id
        return response
