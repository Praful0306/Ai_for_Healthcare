"""Structural guards: route authz/response_model checks and AST scan for bare except/print."""

from __future__ import annotations

import ast
from collections.abc import Iterable
from pathlib import Path

from app.main import app
from fastapi.responses import Response
from fastapi.routing import APIRoute

_PUBLIC_PATHS = frozenset(
    {
        "/api/v1/health",
        "/api/v1/ready",
        "/api/v1/meta",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/users/username-available",
    }
)
_PUBLIC_PREFIXES = ("/api/v1/voice/", "/api/v1/internal/jobs/")


def _dep_names(dependant: object) -> set[str]:
    names: set[str] = set()
    call = getattr(dependant, "call", None)
    if call is not None:
        names.add(getattr(call, "__qualname__", "") or getattr(call, "__name__", ""))
    for sub in getattr(dependant, "dependencies", []):
        names |= _dep_names(sub)
    return names


def test_all_non_public_routes_have_authz_and_response_model() -> None:
    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue
        if not route.path.startswith("/api/v1"):
            continue
        # Response model or explicit Response subclass for binary streams
        is_binary = route.response_class is Response or (
            isinstance(route.response_class, type) and issubclass(route.response_class, Response)
        )
        if route.path.endswith(".pdf") or "/audio/" in route.path:
            assert is_binary or route.response_model is not None, route.path
        else:
            assert route.response_model is not None, f"Missing response_model on {route.path}"

        if route.path in _PUBLIC_PATHS or any(
            route.path.startswith(prefix) for prefix in _PUBLIC_PREFIXES
        ):
            continue

        deps = _dep_names(route.dependant)
        has_authz = any("get_actor" in d or "require_role" in d for d in deps)
        assert has_authz, f"Missing authz dependency on {route.methods} {route.path}: {deps}"


def _owned_python_files() -> Iterable[Path]:
    app_root = Path(__file__).resolve().parents[2] / "app"
    for py_file in app_root.rglob("*.py"):
        rel = py_file.relative_to(app_root).as_posix()
        if rel.startswith("intelligence/") or rel.startswith("modules/appointments/"):
            continue
        if rel == "contracts/schemas.py":
            continue
        yield py_file


def test_ast_no_bare_except_or_print_in_core_code() -> None:
    for py_file in _owned_python_files():
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for node in ast.walk(tree):
            if isinstance(node, ast.ExceptHandler):
                assert node.type is not None, f"Bare except in {py_file}:{node.lineno}"
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                assert node.func.id != "print", f"print() found in {py_file}:{node.lineno}"
