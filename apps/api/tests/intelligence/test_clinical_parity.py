"""Golden vector parity tests (TS == Python), RAG, LLM explain, and B1/B2 endpoints."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import httpx
import pytest
import respx
from app.contracts.schemas import TriageInput
from app.core.config import settings
from app.core.ids import generate_public_code, new_uuid
from app.core.security import hash_password
from app.db.session import system_session
from app.intelligence.clinical.llm_explain import explain_triage
from app.intelligence.clinical.rag import search_guidelines
from app.intelligence.public import evaluate_triage, rules_version
from app.modules.auth.models import User, UserPreference
from app.modules.facilities.models import Village
from app.modules.patients.models import Patient
from fastapi.testclient import TestClient
from tests.core.conftest import auth_headers, login_token

_GOLDEN_PATH = (
    Path(__file__).resolve().parents[4] / "packages" / "clinical-rules" / "vectors" / "golden.json"
)
_GOLDEN_DATA: dict[str, Any] = json.loads(_GOLDEN_PATH.read_text(encoding="utf-8"))
_VECTORS: list[dict[str, Any]] = _GOLDEN_DATA["vectors"]


def test_rules_version_and_vector_count() -> None:
    assert rules_version() == "2026.12.0"
    assert len(_VECTORS) >= 60


@pytest.mark.parametrize("vec", _VECTORS, ids=[v["id"] for v in _VECTORS])
def test_golden_vector_parity(vec: dict[str, Any]) -> None:
    inp = TriageInput.model_validate(vec["input"])
    res = evaluate_triage(inp)
    exp = vec["expected"]

    assert res.rules_version == "2026.12.0"
    assert res.risk == exp["risk"]
    assert res.refer == exp["refer"]
    assert res.recommended_urgency == exp["recommended_urgency"]
    assert res.call_108 == exp["call_108"]
    assert res.red_flags == exp["red_flags"]
    assert len(res.advice_text) > 0
    assert len(res.disclaimer) > 0
    assert res.llm_explanation is None

    if "top_condition" in exp:
        assert len(res.conditions) > 0
        assert res.conditions[0].condition_id == exp["top_condition"]

    if "conditions_include" in exp:
        matched_ids = [c.condition_id for c in res.conditions]
        for cid in exp["conditions_include"]:
            assert cid in matched_ids
        if not exp["conditions_include"]:
            assert matched_ids == []

    if "advice_key" in exp:
        assert res.advice_key == exp["advice_key"]

    if "script_regex" in exp:
        pattern = re.compile(exp["script_regex"])
        assert pattern.search(res.advice_text) is not None
        assert pattern.search(res.disclaimer) is not None


def test_rag_search_finds_icmr_guidelines() -> None:
    docs = search_guidelines("pre-eclampsia bp headache pregnancy", top_k=2)
    assert len(docs) >= 1
    assert docs[0].doc_id == "maternal_complications"

    dengue_docs = search_guidelines("retro-orbital pain platelets rash", top_k=2)
    assert dengue_docs[0].doc_id == "dengue"


def test_llm_explain_simulate_and_live_mocked(monkeypatch: pytest.MonkeyPatch) -> None:
    inp = TriageInput(symptoms=["fever", "chills_rigors"], vitals={"temperature_c": 38.8})
    res = evaluate_triage(inp)

    # Simulate mode never makes external calls
    assert explain_triage(inp, res) is None

    # Live mode with mocked Sarvam HTTP response
    monkeypatch.setattr(settings, "AI_MODE", "live")
    monkeypatch.setattr(settings, "SARVAM_API_KEY", "test-sarvam-key")
    with respx.mock(assert_all_called=True) as mock_http:
        mock_http.post("https://api.sarvam.ai/v1/chat/completions").mock(
            return_value=httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "explanation": "Fever with chills needs a malaria RDT.",
                                        "questions_to_ask": ["How many days of fever?"],
                                        "counselling_points": ["Stay hydrated with ORS."],
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        )
        explained = explain_triage(inp, res)
        assert explained is not None
        assert "malaria RDT" in explained.explanation
        assert explained.model == settings.SARVAM_LLM_MODEL

    # Timeout/error degrades cleanly to None
    with respx.mock() as mock_http:
        mock_http.post("https://api.sarvam.ai/v1/chat/completions").mock(
            side_effect=httpx.TimeoutException("timeout")
        )
        assert explain_triage(inp, res) is None


def test_meta_and_triage_assess_endpoints(client: TestClient) -> None:
    meta_resp = client.get("/api/v1/meta")
    assert meta_resp.status_code == 200
    meta = meta_resp.json()
    assert meta["rules_version"] == "2026.12.0"
    assert meta["features"]["voice_mode"] == "simulate"

    # Unauthenticated POST /triage/assess fails
    unauth = client.post("/api/v1/triage/assess", json={"symptoms": [], "vitals": {}})
    assert unauth.status_code == 401

    with system_session() as db:
        v_id = new_uuid()
        db.add(Village(id=v_id, code="V-TST", name="Garag", district="Dharwad", state="Karnataka"))
        c1_id = new_uuid()
        c2_id = new_uuid()
        pw = hash_password("Pass@1234")
        db.add(
            User(
                id=c1_id,
                role="citizen",
                status="ACTIVE",
                username="cit1",
                public_code=generate_public_code("SH"),
                password_hash=pw,
                full_name="Lakshmi",
            )
        )
        db.add(
            User(
                id=c2_id,
                role="citizen",
                status="ACTIVE",
                username="cit2",
                public_code=generate_public_code("SH"),
                password_hash=pw,
                full_name="Other",
            )
        )
        db.add(UserPreference(user_id=c1_id, preferred_language="kn"))
        db.add(UserPreference(user_id=c2_id, preferred_language="en"))
        db.flush()
        p2_id = new_uuid()
        db.add(
            Patient(
                id=p2_id,
                health_id=generate_public_code("SH"),
                owner_user_id=c2_id,
                full_name="Other Patient",
                sex="F",
                village_id=v_id,
            )
        )
        db.commit()

    tok = login_token(client, "cit1", "Pass@1234")
    ok_resp = client.post(
        "/api/v1/triage/assess",
        headers=auth_headers(tok),
        json={
            "is_pregnant": True,
            "symptoms": ["headache"],
            "vitals": {"bp_systolic": 150, "bp_diastolic": 100},
            "language": "kn",
        },
    )
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["risk"] == "EMERGENCY"
    assert "RF_PREECLAMPSIA" in body["red_flags"]
    assert body["call_108"] is True
    assert body["asha_kit_medicines"] == []  # stripped for citizen

    # Out-of-scope patient_id returns 404
    bad_resp = client.post(
        "/api/v1/triage/assess",
        headers=auth_headers(tok),
        json={"patient_id": str(p2_id), "symptoms": [], "vitals": {}},
    )
    assert bad_resp.status_code == 404
