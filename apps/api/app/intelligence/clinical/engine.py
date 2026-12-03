"""Pure deterministic Python clinical rules engine interpreting rules.json."""

from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any, cast

from app.contracts.schemas import (
    Lang,
    RiskLevel,
    TriageConditionMatch,
    TriageInput,
    TriageResult,
    Urgency,
)

_RISK_RANK: dict[RiskLevel, int] = {
    "LOW": 0,
    "MEDIUM": 1,
    "HIGH": 2,
    "EMERGENCY": 3,
}


def _rules_path() -> Path:
    monorepo_path = (
        Path(__file__).resolve().parents[5] / "packages" / "clinical-rules" / "rules.json"
    )
    if monorepo_path.exists():
        return monorepo_path
    return Path(__file__).resolve().parent / "rules.json"


@lru_cache(maxsize=1)
def load_rules() -> dict[str, Any]:
    """Load and cache the clinical ruleset JSON."""
    data = json.loads(_rules_path().read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise RuntimeError("Clinical rules.json root must be a JSON object.")
    return data


def rules_version() -> str:
    """Return the active clinical ruleset version."""
    return str(load_rules()["version"])


def _max_risk(a: RiskLevel, b: RiskLevel) -> RiskLevel:
    return b if _RISK_RANK[b] > _RISK_RANK[a] else a


def _resolve_lang(lang: str | None) -> Lang:
    if lang in ("kn", "hi", "en"):
        return cast(Lang, lang)
    return "en"


def _compare_numeric(actual: float, op: str, expected: float) -> bool:
    if op == ">=":
        return actual >= expected
    if op == ">":
        return actual > expected
    if op == "<=":
        return actual <= expected
    if op == "<":
        return actual < expected
    if op == "==":
        return actual == expected
    if op == "!=":
        return actual != expected
    return False


def _eval_patient_leaf(
    field: str, op: str, expected: bool | float | int | str, inp: TriageInput
) -> bool:
    if field == "is_pregnant":
        actual_bool = bool(inp.is_pregnant)
        target_bool = bool(expected)
        if op == "==":
            return actual_bool == target_bool
        if op == "!=":
            return actual_bool != target_bool
        return False

    if field == "sex":
        if inp.sex is None:
            return False
        if op == "==":
            return inp.sex == str(expected)
        if op == "!=":
            return inp.sex != str(expected)
        return False

    raw_val = getattr(inp, field, None)
    if not isinstance(raw_val, (int, float)) or isinstance(raw_val, bool):
        return False
    if math.isnan(float(raw_val)):
        return False
    if not isinstance(expected, (int, float)) or isinstance(expected, bool):
        return False
    return _compare_numeric(float(raw_val), op, float(expected))


def _eval_dsl(node: dict[str, Any], inp: TriageInput, symptom_set: set[str]) -> bool:
    if "all" in node:
        return all(_eval_dsl(child, inp, symptom_set) for child in node["all"])
    if "any" in node:
        return any(_eval_dsl(child, inp, symptom_set) for child in node["any"])
    if "not" in node:
        return not _eval_dsl(node["not"], inp, symptom_set)
    if "symptom" in node:
        return str(node["symptom"]) in symptom_set
    if "symptom_any" in node:
        return any(str(s) in symptom_set for s in node["symptom_any"])
    if "vital" in node:
        vital_code = node["vital"]
        val = inp.vitals.get(vital_code)
        if val is None or math.isnan(float(val)):
            return False
        return _compare_numeric(float(val), str(node["op"]), float(node["value"]))
    return _eval_patient_leaf(str(node["patient"]), str(node["op"]), node["value"], inp)


def _matches_band(val: float, band: dict[str, Any] | None) -> bool:
    if not band:
        return False
    low = band.get("low")
    if low is not None and val < float(low):
        return True
    high = band.get("high")
    return high is not None and val >= float(high)


def _unique_strings(lists: list[list[str]]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for items in lists:
        for item in items:
            if item not in seen:
                seen.add(item)
                out.append(item)
    return out


def evaluate_triage(inp: TriageInput) -> TriageResult:
    """Pure, deterministic clinical triage evaluation matching ts/engine.ts."""
    rules = load_rules()
    lang = _resolve_lang(inp.language)
    symptom_set: set[str] = {str(s) for s in inp.symptoms}

    risk: RiskLevel = "LOW"
    call_108 = False

    # 1. Evaluate red flags
    fired_red_flags: list[dict[str, Any]] = []
    for rf in rules["red_flags"]:
        if _eval_dsl(rf["rule"], inp, symptom_set):
            fired_red_flags.append(rf)
            risk = _max_risk(risk, cast(RiskLevel, rf["risk"]))
            if rf.get("call_108"):
                call_108 = True

    # 2. Evaluate vital ranges
    for code, v_range in rules["vital_ranges"].items():
        val_raw = inp.vitals.get(code)
        if val_raw is None:
            continue
        val = float(val_raw)
        if math.isnan(val):
            continue
        crit = v_range.get("critical")
        if _matches_band(val, crit):
            risk = _max_risk(risk, "EMERGENCY")
            if crit and crit.get("call_108"):
                call_108 = True
        elif _matches_band(val, v_range.get("high")):
            risk = _max_risk(risk, "HIGH")
        elif _matches_band(val, v_range.get("medium")):
            risk = _max_risk(risk, "MEDIUM")

    # 3. Evaluate pregnancy high-risk rules
    for hr in rules["pregnancy_high_risk_rules"]:
        if _eval_dsl(hr["rule"], inp, symptom_set):
            risk = _max_risk(risk, cast(RiskLevel, hr["risk"]))

    # 4. Evaluate 12 ICMR conditions
    matched_entries: list[tuple[dict[str, Any], TriageConditionMatch]] = []
    for cond in rules["conditions"]:
        when_node = cond.get("when")
        if when_node is not None and not _eval_dsl(when_node, inp, symptom_set):
            continue

        score = 0.0
        matched_symptoms: list[str] = []
        for sym, weight in cond["symptom_weights"].items():
            if sym in symptom_set:
                score += float(weight)
                matched_symptoms.append(sym)

        matched_vitals: list[str] = []
        for vb in cond["vital_boosts"]:
            v_raw = inp.vitals.get(vb["code"])
            if (
                v_raw is not None
                and not math.isnan(float(v_raw))
                and _compare_numeric(float(v_raw), str(vb["op"]), float(vb["value"]))
            ):
                score += float(vb["boost"])
                if vb["code"] not in matched_vitals:
                    matched_vitals.append(vb["code"])

        score = round(score, 2)
        if score >= float(cond["min_score"]):
            risk = _max_risk(risk, cast(RiskLevel, cond["base_risk"]))
            for esc in cond["escalations"]:
                if _eval_dsl(esc["when"], inp, symptom_set):
                    risk = _max_risk(risk, cast(RiskLevel, esc["risk"]))
                    if esc.get("call_108"):
                        call_108 = True

            matched_entries.append(
                (
                    cond,
                    TriageConditionMatch(
                        condition_id=str(cond["id"]),
                        name=str(cond["name"][lang]),
                        score=score,
                        matched_symptoms=matched_symptoms,
                        matched_vitals=matched_vitals,
                    ),
                )
            )

    matched_entries.sort(key=lambda item: (-item[1].score, item[1].condition_id))

    # 5. Finalize risk, urgency, refer, and call_108
    if risk == "EMERGENCY":
        call_108 = True
    refer = risk in ("HIGH", "EMERGENCY")
    recommended_urgency: Urgency = (
        "EMERGENCY" if risk == "EMERGENCY" else ("URGENT" if risk == "HIGH" else "ROUTINE")
    )

    # 6. Select primary advice and aggregate action lists
    if fired_red_flags:
        emergency_rf = next((rf for rf in fired_red_flags if rf["risk"] == "EMERGENCY"), None)
        primary_rf = emergency_rf if emergency_rf is not None else fired_red_flags[0]
        advice_key = str(primary_rf["advice_key"])
        advice_text = str(primary_rf["advice"][lang])
    elif matched_entries:
        primary_cond = matched_entries[0][0]
        advice_key = str(primary_cond["advice_key"])
        advice_text = str(primary_cond["advice"][lang])
    else:
        fallback = rules["default_advice"][risk]
        advice_key = str(fallback["advice_key"])
        advice_text = str(fallback["advice"][lang])

    collected_asha_actions = _unique_strings(
        [list(rf["asha_actions"][lang]) for rf in fired_red_flags]
        + [list(entry[0]["asha_actions"][lang]) for entry in matched_entries]
    )
    asha_actions = (
        collected_asha_actions
        if collected_asha_actions
        else list(rules["default_advice"][risk]["asha_actions"][lang])
    )

    asha_kit_medicines = _unique_strings(
        [list(entry[0]["asha_kit_medicines"][lang]) for entry in matched_entries]
    )

    collected_self_care = _unique_strings(
        [list(entry[0]["self_care"][lang]) for entry in matched_entries]
    )
    self_care = (
        collected_self_care
        if collected_self_care
        else list(rules["default_advice"][risk]["self_care"][lang])
    )

    return TriageResult(
        rules_version=str(rules["version"]),
        risk=risk,
        refer=refer,
        recommended_urgency=recommended_urgency,
        red_flags=[str(rf["id"]) for rf in fired_red_flags],
        conditions=[entry[1] for entry in matched_entries],
        advice_key=advice_key,
        advice_text=advice_text,
        asha_actions=asha_actions,
        asha_kit_medicines=asha_kit_medicines,
        self_care=self_care,
        call_108=call_108,
        disclaimer=str(rules["disclaimer"][lang]),
        llm_explanation=None,
    )
