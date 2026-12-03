"""Shared pytest fixtures targeting sahayak_test (sahayak_app role with RLS enforced)."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any

import pytest
from app.core.config import settings
from app.core.ratelimit import limiter
from app.db import session as db_session
from app.main import app
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

_TEST_APP_URL = settings.TEST_DATABASE_URL or settings.DATABASE_URL
_TEST_OWNER_URL = settings.TEST_DATABASE_URL_DIRECT or settings.DATABASE_URL_DIRECT

_test_engine = create_engine(
    _TEST_APP_URL,
    pool_size=5,
    pool_pre_ping=True,
    connect_args={"prepare_threshold": None, "connect_timeout": 10},
)
_TestSessionLocal = sessionmaker(
    bind=_test_engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)

# Bind app session factory to sahayak_test for all tests
db_session.engine = _test_engine
db_session.SessionLocal = _TestSessionLocal


def reset_test_db() -> None:
    """Truncate all public tables in sahayak_test and re-seed voice_budget singleton."""
    owner_engine = create_engine(_TEST_OWNER_URL, pool_pre_ping=True)
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE "
                "voice_tool_invocations, voice_webhook_events, voice_calls, "
                "message_deliveries, message_jobs, push_subscriptions, "
                "assistant_turns, assistant_sessions, tts_cache, job_runs, "
                "appointments, availability_exceptions, doctor_availability, "
                "referral_packets, consultations, referrals, triage_assessments, "
                "observations, encounters, access_extension_requests, access_grants, "
                "access_codes, tasks, notifications, audit_log, credential_slips, "
                "domain_events, change_log, patients, sessions, asha_villages, "
                "asha_profiles, doctor_profiles, user_preferences, users, "
                "villages, facilities "
                "RESTART IDENTITY CASCADE"
            )
        )
        conn.execute(
            text(
                "INSERT INTO voice_budget "
                "(id, total_minutes_cap, daily_minutes_cap, minutes_used_total, "
                "minutes_used_today, minutes_reserved, day, kill_switch) "
                "VALUES (1, 1.5, 1.5, 0.0, 0.0, 0.0, CURRENT_DATE, false) "
                "ON CONFLICT (id) DO UPDATE SET "
                "total_minutes_cap=1.5, daily_minutes_cap=1.5, "
                "minutes_used_total=0.0, minutes_used_today=0.0, "
                "minutes_reserved=0.0, kill_switch=false"
            )
        )
    owner_engine.dispose()


@pytest.fixture(autouse=True)
def _clean_db_and_ratelimit() -> Generator[None, None, None]:
    limiter.enabled = False
    reset_test_db()
    yield
    limiter.enabled = True


@pytest.fixture()
def client() -> TestClient:
    """FastAPI TestClient bound to sahayak_test."""
    return TestClient(app)


def auth_headers(token: str) -> dict[str, str]:
    """Build Bearer Authorization header."""
    return {"Authorization": f"Bearer {token}"}


def login_token(client: TestClient, identifier: str, password: str) -> str:
    """Log in via /api/v1/auth/login and return access_token."""
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password},
    )
    assert resp.status_code == 200, resp.text
    data: dict[str, Any] = resp.json()
    return str(data["access_token"])
