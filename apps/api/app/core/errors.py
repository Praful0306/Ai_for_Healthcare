"""Typed application exceptions and FastAPI error envelope handlers."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.contracts.schemas import ApiError, ApiErrorBody, ErrorCode
from app.core.logging import get_request_id

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Base typed error serialized into the ApiError envelope."""

    code: ErrorCode = "INTERNAL_ERROR"
    status: int = 500
    message: str = "An error occurred."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: ErrorCode | None = None,
        status: int | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        if code is not None:
            self.code = code
        if status is not None:
            self.status = status
        if message is not None:
            self.message = message
        self.details = details
        super().__init__(self.message)


class NotFound(AppError):
    code: ErrorCode = "NOT_FOUND"
    status: int = 404
    message: str = "Resource not found."


class Forbidden(AppError):
    code: ErrorCode = "FORBIDDEN"
    status: int = 403
    message: str = "You do not have permission to perform this action."


class Conflict(AppError):
    code: ErrorCode = "CONFLICT"
    status: int = 409
    message: str = "Resource conflict."


class SlotTaken(Conflict):
    code: ErrorCode = "SLOT_TAKEN"
    status: int = 409
    message: str = "Selected appointment slot is no longer available."


class BudgetExhausted(AppError):
    code: ErrorCode = "BUDGET_EXHAUSTED"
    status: int = 429
    message: str = "Configured budget has been exhausted."


class ValidationErr(AppError):
    code: ErrorCode = "VALIDATION_ERROR"
    status: int = 422
    message: str = "Invalid request input."


class AuthError(AppError):
    code: ErrorCode = "AUTH_INVALID_CREDENTIALS"
    status: int = 401
    message: str = "Authentication failed."


class DoctorNotVerified(Forbidden):
    code: ErrorCode = "DOCTOR_NOT_VERIFIED"
    status: int = 403
    message: str = "Doctor account is not approved."


class AccessCodeInvalid(AppError):
    code: ErrorCode = "ACCESS_CODE_INVALID"
    status: int = 400
    message: str = "Access code is invalid, expired, or already used."


class AccessCodeRateLimited(AppError):
    code: ErrorCode = "ACCESS_CODE_RATE_LIMITED"
    status: int = 429
    message: str = "Too many invalid access code attempts."


class RateLimited(AppError):
    code: ErrorCode = "RATE_LIMITED"
    status: int = 429
    message: str = "Too many requests. Please try again later."


class ProviderUnavailable(AppError):
    code: ErrorCode = "PROVIDER_UNAVAILABLE"
    status: int = 503
    message: str = "External provider is temporarily unavailable."


def _error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    details: dict[str, Any] | None = None,
) -> JSONResponse:
    body = ApiError(
        error=ApiErrorBody(
            code=code,
            message=message,
            details=details,
            request_id=get_request_id(),
        )
    )
    return JSONResponse(status_code=status_code, content=body.model_dump(mode="json"))


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers producing ApiError envelopes."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return _error_response(exc.status, exc.code, exc.message, exc.details)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return _error_response(
            422,
            "VALIDATION_ERROR",
            "Request validation failed.",
            {"errors": exc.errors()},
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        status_map: dict[int, ErrorCode] = {
            401: "AUTH_INVALID_CREDENTIALS",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
        }
        code = status_map.get(exc.status_code, "INTERNAL_ERROR")
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return _error_response(exc.status_code, code, detail)

    @app.exception_handler(RateLimitExceeded)
    async def handle_rate_limit(_request: Request, exc: RateLimitExceeded) -> JSONResponse:
        return _error_response(429, "RATE_LIMITED", f"Rate limit exceeded: {exc.detail}")

    @app.exception_handler(Exception)
    async def handle_unexpected(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled exception: %s", exc)
        return _error_response(500, "INTERNAL_ERROR", "An unexpected internal error occurred.")
