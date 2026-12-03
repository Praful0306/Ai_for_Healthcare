"""Pytest fixtures for intelligence test suite targeting sahayak_test with RLS."""

from __future__ import annotations

from collections.abc import Generator

import pytest
from app.core.ratelimit import limiter
from app.main import app
from fastapi.testclient import TestClient
from tests.core.conftest import (
    auth_headers,
    login_token,
    reset_test_db,
)


@pytest.fixture(autouse=True)
def _clean_db_and_ratelimit() -> Generator[None, None, None]:
    limiter.enabled = False
    reset_test_db()
    yield
    limiter.enabled = True


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


__all__ = ["auth_headers", "client", "login_token"]
