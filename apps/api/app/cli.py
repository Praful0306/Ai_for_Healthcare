"""Sahayak AI CLI entrypoint (seed-demo, create-admin, dev)."""

from __future__ import annotations

import argparse
import sys

import uvicorn

from app.core.config import settings
from app.core.ids import generate_public_code
from app.core.security import hash_password
from app.db.session import system_session
from app.modules.auth.models import User, UserPreference


def _cmd_create_admin(args: argparse.Namespace) -> int:
    """Create an admin user in the database."""
    with system_session() as db:
        user = User(
            role="admin",
            status="ACTIVE",
            username=args.username,
            email=args.email,
            public_code=generate_public_code("AD"),
            password_hash=hash_password(args.password),
            full_name=args.full_name,
            must_change_password=bool(args.must_change_password),
        )
        db.add(user)
        db.flush()
        db.add(UserPreference(user_id=user.id, preferred_language="en"))
    sys.stdout.write(f"Created admin user '{args.username}' ({user.public_code})\n")
    return 0


def _cmd_seed_demo(_args: argparse.Namespace) -> int:
    """Seed development demo data."""
    if settings.is_prod:
        sys.stderr.write("Refusing to run seed-demo in production environment.\n")
        return 1
    from app.seed import run_seed_demo

    run_seed_demo()
    return 0


def _cmd_dev(args: argparse.Namespace) -> int:
    """Run local uvicorn development server."""
    uvicorn.run("app.main:app", host=args.host, port=args.port, reload=True)
    return 0


def app_cli() -> None:
    """CLI entrypoint registered as `sahayak`."""
    parser = argparse.ArgumentParser(prog="sahayak", description="Sahayak AI CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_admin = sub.add_parser("create-admin", help="Create an admin account")
    p_admin.add_argument("--username", required=True)
    p_admin.add_argument("--email", required=True)
    p_admin.add_argument("--full-name", required=True)
    p_admin.add_argument("--password", required=True)
    p_admin.add_argument("--must-change-password", action="store_true")
    p_admin.set_defaults(func=_cmd_create_admin)

    p_seed = sub.add_parser("seed-demo", help="Seed local demo data (dev only)")
    p_seed.set_defaults(func=_cmd_seed_demo)

    p_dev = sub.add_parser("dev", help="Run local FastAPI development server")
    p_dev.add_argument("--host", default="127.0.0.1")
    p_dev.add_argument("--port", type=int, default=8000)
    p_dev.set_defaults(func=_cmd_dev)

    args = parser.parse_args()
    raise SystemExit(args.func(args))
