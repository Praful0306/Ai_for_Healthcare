"""FROZEN CONTRACT — Sahayak AI public clinical intelligence interface."""

from __future__ import annotations

from app.contracts.schemas import TriageInput, TriageResult


def rules_version() -> str:
    """Return the active clinical ruleset version."""
    from app.intelligence.clinical.engine import rules_version as _rules_version

    return _rules_version()


def evaluate_triage(inp: TriageInput) -> TriageResult:
    """Pure, deterministic clinical triage evaluation. Body replaced by Agent B."""
    from app.intelligence.clinical.engine import evaluate_triage as _evaluate_triage

    return _evaluate_triage(inp)
