"""FastAPI application factory, middleware, health/ready probes, and router discovery."""

from __future__ import annotations

import importlib
import logging
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI
from pydantic import BaseModel
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import RequestIDMiddleware, configure_logging
from app.core.middleware import EdgeSecretMiddleware
from app.core.ratelimit import limiter
from app.db.session import get_db

logger = logging.getLogger(__name__)


class HealthStatus(BaseModel):
    """Health and readiness probe response."""

    status: str = "ok"


def _discover_routers(app: FastAPI) -> None:
    """Import and mount every router in modules/*/router.py and intelligence/*/router.py."""
    app_dir = Path(__file__).resolve().parent
    patterns = ("modules/*/router.py", "intelligence/*/router.py")
    router_files: list[Path] = []
    for pattern in patterns:
        router_files.extend(sorted(app_dir.glob(pattern)))

    for router_file in router_files:
        rel = router_file.relative_to(app_dir).with_suffix("")
        mod_name = "app." + ".".join(rel.parts)
        try:
            module = importlib.import_module(mod_name)
            router = getattr(module, "router", None)
            if not isinstance(router, APIRouter):
                raise RuntimeError(f"{mod_name} must export an APIRouter named 'router'")
            app.include_router(router, prefix="/api/v1")
            logger.info("Included router: %s", mod_name)
        except Exception:
            logger.exception("Failed to load router module: %s", mod_name)
            raise


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    configure_logging()
    docs_enabled = settings.DOCS_ENABLED or not settings.is_prod

    app = FastAPI(
        title="Sahayak AI API",
        version="2.0.0",
        docs_url="/api/v1/docs" if docs_enabled else None,
        redoc_url="/api/v1/redoc" if docs_enabled else None,
        openapi_url="/api/v1/openapi.json" if docs_enabled else None,
    )

    app.state.limiter = limiter
    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(EdgeSecretMiddleware)
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/api/v1/health", response_model=HealthStatus, tags=["system"])
    def health() -> HealthStatus:
        """Liveness check without touching the database."""
        return HealthStatus(status="ok")

    @app.get("/api/v1/ready", response_model=HealthStatus, tags=["system"])
    def ready(db: Session = Depends(get_db)) -> HealthStatus:
        """Readiness check verifying database connectivity."""
        db.execute(text("SELECT 1"))
        return HealthStatus(status="ok")

    _discover_routers(app)
    return app


app = create_app()
