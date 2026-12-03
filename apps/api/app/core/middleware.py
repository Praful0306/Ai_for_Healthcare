"""Edge secret verification middleware for Cloudflare Worker proxy protection."""

from __future__ import annotations

import hmac
from collections.abc import Awaitable, Callable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.contracts.schemas import ApiError, ApiErrorBody
from app.core.config import settings
from app.core.logging import get_request_id

_BYPASS_PREFIXES = ("/api/v1/health", "/api/v1/ready", "/api/v1/voice/")


class EdgeSecretMiddleware(BaseHTTPMiddleware):
    """Require X-Edge-Secret in non-development environments outside probes/voice."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        if settings.ENV in ("development", "test") or not settings.EDGE_SECRET:
            return await call_next(request)

        path = request.url.path
        if any(path.startswith(prefix) for prefix in _BYPASS_PREFIXES):
            return await call_next(request)

        provided = request.headers.get("X-Edge-Secret", "")
        if not provided or not hmac.compare_digest(provided, settings.EDGE_SECRET):
            body = ApiError(
                error=ApiErrorBody(
                    code="FORBIDDEN",
                    message="Missing or invalid edge secret.",
                    details=None,
                    request_id=get_request_id(),
                )
            )
            return JSONResponse(status_code=403, content=body.model_dump(mode="json"))

        return await call_next(request)
