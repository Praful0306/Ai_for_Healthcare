"""SlowAPI rate limiter configuration."""

from __future__ import annotations

from slowapi import Limiter
from slowapi.util import get_remote_address
from starlette.requests import Request


def rate_limit_key(request: Request) -> str:
    """Key rate limits by authenticated user state when set, falling back to client IP."""
    user_id = getattr(request.state, "user_id", None)
    if user_id:
        return f"user:{user_id}"
    return str(get_remote_address(request))


limiter = Limiter(key_func=rate_limit_key, headers_enabled=False)
