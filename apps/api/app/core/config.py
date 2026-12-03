"""Application configuration via pydantic-settings with startup validation."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"


class Settings(BaseSettings):
    """Validated runtime settings loaded from environment and ../../.env."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_ENV), "../../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENV: Literal["development", "staging", "test", "production"] = "development"
    APP_BASE_URL: str = "http://localhost:5173"

    DATABASE_URL: str = Field(min_length=1)
    DATABASE_URL_DIRECT: str = ""
    TEST_DATABASE_URL: str = ""
    TEST_DATABASE_URL_DIRECT: str = ""

    JWT_SECRET: str = Field(min_length=16)
    EDGE_SECRET: str = ""
    JOBS_SECRET: str = ""

    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_DAYS_ASHA: int = 30
    REFRESH_DAYS_DEFAULT: int = 14
    REFRESH_HOURS_ADMIN: int = 12

    ADMIN_REQUIRE_TOTP: bool = False
    TOTP_ENCRYPTION_KEY: str = ""
    GOOGLE_CLIENT_ID: str = ""
    TURNSTILE_SECRET: str = ""
    TIMEZONE: str = "Asia/Kolkata"
    DOCS_ENABLED: bool = True

    S3_ENDPOINT: str = ""
    S3_BUCKET: str = "sahayak-files"
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_FORCE_PATH_STYLE: bool = True

    AUTOMATION_ENABLED: bool = True
    QUIET_HOURS_PUSH: str = "07:00-21:00"
    QUIET_HOURS_VOICE: str = "09:00-19:00"

    VOICE_ENABLED: bool = True
    VOICE_MODE: Literal["simulate", "live"] = "simulate"
    OMNIDIM_API_KEY: str = ""
    OMNIDIM_AGENT_ID: str = ""
    OMNIDIM_FROM_NUMBER_ID: str = ""
    VOICE_TOOL_KEY: str = ""
    VOICE_WEBHOOK_PATH_SECRET: str = ""
    VOICE_META_KEY: str = ""
    VOICE_ALLOWED_NUMBERS: str = ""
    VOICE_MAX_CALL_MINUTES: float = 1.5
    VOICE_TOTAL_MINUTES_CAP: float = 1.5
    VOICE_RATE_USD_PER_MIN: float = 0.063
    VOICE_RESERVE_FOR_PRIORITY1: float = 0.0
    VOICE_KEEP_TRANSCRIPT: bool = False

    AI_MODE: Literal["simulate", "live"] = "simulate"
    SARVAM_API_KEY: str = ""
    SARVAM_STT_MODEL: str = "saaras:v3"
    SARVAM_TTS_MODEL: str = "bulbul:v3"
    SARVAM_LLM_MODEL: str = "sarvam-105b"
    ASSEMBLYAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    STT_MONTHLY_CAP_INR: float = 200.0
    TTS_MONTHLY_CAP_INR: float = 200.0
    LLM_MONTHLY_CAP_INR: float = 200.0
    OCR_MONTHLY_CAP_INR: float = 200.0

    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:admin@sahayak.local"

    @model_validator(mode="after")
    def validate_voice_safety(self) -> Settings:
        """Require explicit allowlist when VOICE_MODE=live outside production."""
        if (
            self.VOICE_MODE == "live"
            and self.ENV != "production"
            and not self.voice_allowed_numbers_list
        ):
            raise ValueError(
                "VOICE_ALLOWED_NUMBERS must be non-empty when VOICE_MODE=live in non-prod"
            )
        return self

    @property
    def is_prod(self) -> bool:
        """Return True if running in production."""
        return self.ENV == "production"

    @property
    def voice_allowed_numbers_list(self) -> list[str]:
        """Parse comma-separated allowlisted E.164 phone numbers."""
        return [n.strip() for n in self.VOICE_ALLOWED_NUMBERS.split(",") if n.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached validated Settings instance."""
    return Settings()


settings = get_settings()
