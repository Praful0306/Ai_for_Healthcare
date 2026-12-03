import base64
import json
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx
from pypdf import PdfReader
import io

from ..config import GEMINI_API_KEY, GROQ_API_KEY, HF_API_KEY
from ..rag.vector_store import get_vector_store

# 12 ICMR protocol scoring rules (Tier 4 offline fallback & clinical scoring engine)
ICMR_PROTOCOLS: List[Dict[str, Any]] = [
    {
        "id": "maternal_complications",
        "disease_name": "Maternal Complications",
        "keywords": ["pregnant", "pregnancy", "bleeding", "vaginal", "convulsion", "eclampsia", "fetal", "swelling", "blurred vision", "epigastric"],
        "red_flags": ["vaginal bleeding", "convulsion", "seizure", "bp >= 140/90", "absent fetal", "blurred vision", "severe headache"],
        "medications": ["Magnesium Sulfate (medical officer protocol only)", "Iron + Folic Acid"],
        "recommendations": [
            "Immediate referral to First Referral Unit (FRU) / CHC via 108/102 ambulance",
            "Place patient in left lateral position during transport",
            "Monitor blood pressure and fetal heart rate continuously"
        ],
        "action_items": ["Call 108 ambulance immediately", "Measure BP and urine protein", "Notify Medical Officer at PHC/CHC"],
        "warning_signs": ["Vaginal bleeding", "BP >= 140/90 mmHg in pregnancy", "Convulsions or severe headache", "Decreased/absent fetal movement"],
        "followup_days": 1,
        "base_risk": "HIGH",
    },
    {
        "id": "malaria",
        "disease_name": "Malaria",
        "keywords": ["chills", "rigors", "fever", "shivering", "sweating", "headache", "intermittent fever", "malaria", "pallor"],
        "red_flags": ["altered sensorium", "seizures", "jaundice", "dark urine", "severe anemia", "persistent vomiting"],
        "medications": ["Paracetamol 500mg (fever)", "ACT / Chloroquine after RDT confirmation"],
        "recommendations": [
            "Perform Malaria Rapid Diagnostic Test (RDT) and peripheral blood smear immediately",
            "Ensure oral hydration and Paracetamol for fever",
            "Complete full ACT or Chloroquine + Primaquine regimen per ICMR"
        ],
        "action_items": ["Run Pf/Pv RDT test", "Collect blood smear", "Reassess fever clearance in 48 hours"],
        "warning_signs": ["Confusion or drowsiness", "Seizures", "Dark/cola-colored urine", "Persistent vomiting or inability to drink"],
        "followup_days": 2,
        "base_risk": "MODERATE",
    },
    {
        "id": "dengue",
        "disease_name": "Dengue",
        "keywords": ["retro-orbital", "eye pain", "breakbone", "rash", "joint pain", "myalgia", "high fever", "dengue", "petechiae"],
        "red_flags": ["abdominal pain", "bleeding", "gum bleed", "nosebleed", "persistent vomiting", "lethargy", "platelet", "cold extremities"],
        "medications": ["Paracetamol (avoid NSAIDs/Ibuprofen/Aspirin)", "Oral Rehydration Solution (ORS)"],
        "recommendations": [
            "Order NS1 antigen (days 1-5) or IgM ELISA and daily CBC/platelet count",
            "Strict oral hydration with ORS and fluids",
            "Strictly AVOID Aspirin, Ibuprofen, and Diclofenac due to bleeding risk"
        ],
        "action_items": ["Check platelet count", "Start ORS hydration", "Monitor daily for warning signs"],
        "warning_signs": ["Severe abdominal pain", "Mucosal bleeding (gums/nose)", "Persistent vomiting", "Sudden drop in platelets or cold clammy skin"],
        "followup_days": 2,
        "base_risk": "MODERATE",
    },
    {
        "id": "tb",
        "disease_name": "Tuberculosis",
        "keywords": ["cough", "2 weeks", "two weeks", "night sweats", "weight loss", "hemoptysis", "blood in sputum", "evening fever", "tb", "tuberculosis"],
        "red_flags": ["blood in sputum", "hemoptysis", "severe breathlessness", "chest pain"],
        "medications": ["NTEP/DOTS Regimen (2HRZE + 4HRE) upon confirmation"],
        "recommendations": [
            "Collect 2 sputum samples (spot and early morning) for AFB / CBNAAT",
            "Refer to nearest NTEP/DOTS center for chest X-ray and therapy initiation",
            "Screen household contacts and advise cough hygiene"
        ],
        "action_items": ["Collect sputum samples", "Refer to DOTS center", "Follow up sputum result in 7 days"],
        "warning_signs": ["Coughing up blood (hemoptysis)", "Severe breathlessness", "Extreme weight loss or chest pain"],
        "followup_days": 7,
        "base_risk": "HIGH",
    },
    {
        "id": "cholera",
        "disease_name": "Cholera",
        "keywords": ["rice water", "profuse watery", "watery diarrhea", "cholera", "severe dehydration", "sunken eyes", "muscle cramps"],
        "red_flags": ["unconscious", "lethargy", "sunken eyes", "no urine", "skin pinch", "unable to drink", "shock"],
        "medications": ["Low-osmolarity ORS", "Zinc 20mg", "Doxycycline / Azithromycin (outbreak protocol)"],
        "recommendations": [
            "Start immediate aggressive ORS rehydration",
            "Refer urgently for IV Ringer's Lactate if severe dehydration is present",
            "Notify district IDSP surveillance and chlorinate drinking water"
        ],
        "action_items": ["Start ORS immediately", "Assess dehydration status", "Report suspected cholera to district health officer"],
        "warning_signs": ["Inability to drink or persistent vomiting", "No urine output > 6 hours", "Lethargy, sunken eyes, or slow skin pinch > 2s"],
        "followup_days": 1,
        "base_risk": "HIGH",
    },
    {
        "id": "pneumonia",
        "disease_name": "Pneumonia",
        "keywords": ["fast breathing", "tachypnea", "chest indrawing", "productive cough", "sputum", "chest pain", "pneumonia", "crackles", "shortness of breath"],
        "red_flags": ["spo2 < 92", "chest indrawing", "cyanosis", "grunting", "convulsions", "unable to feed", "severe breathlessness"],
        "medications": ["Amoxicillin dispersible tablets (IMNCI/physician)", "Paracetamol"],
        "recommendations": [
            "Measure respiratory rate and pulse oximetry (SpO2) immediately",
            "Initiate antibiotic therapy per IMNCI/ICMR protocol",
            "Refer immediately if SpO2 < 92% or chest indrawing is present"
        ],
        "action_items": ["Check SpO2 and respiratory rate", "Refer if danger signs present", "Reassess in 48 hours"],
        "warning_signs": ["SpO2 < 92%", "Lower chest wall indrawing", "Bluish lips (cyanosis) or inability to feed"],
        "followup_days": 2,
        "base_risk": "HIGH",
    },
    {
        "id": "typhoid",
        "disease_name": "Typhoid",
        "keywords": ["step ladder", "sustained fever", "abdominal pain", "constipation", "coated tongue", "typhoid", "enteric", "frontal headache"],
        "red_flags": ["severe abdominal pain", "guarding", "gi bleed", "melena", "delirium", "confusion"],
        "medications": ["Azithromycin / Cefixime (per physician prescription)", "Paracetamol"],
        "recommendations": [
            "Advise blood culture / Typhidot IgM confirmation",
            "Ensure adequate hydration, soft diet, and hand hygiene",
            "Refer to PHC physician for targeted antibiotic therapy"
        ],
        "action_items": ["Refer for blood culture / Typhidot", "Monitor fever daily", "Reassess in 3 days"],
        "warning_signs": ["Severe abdominal pain or rigidity", "Black/tarry stools (GI bleeding)", "Confusion or persistent vomiting"],
        "followup_days": 3,
        "base_risk": "MODERATE",
    },
    {
        "id": "diarrhea",
        "disease_name": "Acute Diarrhea",
        "keywords": ["loose stools", "watery stool", "diarrhea", "vomiting", "cramps", "dehydration", "gastroenteritis"],
        "red_flags": ["blood in stool", "dysentery", "sunken eyes", "skin pinch", "unable to drink", "oliguria"],
        "medications": ["Low-osmolarity ORS", "Zinc 20mg/day for 14 days"],
        "recommendations": [
            "Administer ORS after every loose stool",
            "Provide Zinc supplementation for 14 days (10mg if < 6 months)",
            "Continue breastfeeding and age-appropriate nutrition"
        ],
        "action_items": ["Provide 2 packets of ORS", "Start Zinc course", "Reassess hydration in 48 hours"],
        "warning_signs": ["Blood or mucus in stool", "Sunken eyes or dry mouth", "Persistent vomiting or lethargy"],
        "followup_days": 2,
        "base_risk": "LOW",
    },
    {
        "id": "covid19",
        "disease_name": "COVID-19",
        "keywords": ["loss of taste", "loss of smell", "anosmia", "dry cough", "sore throat", "covid", "body ache", "fatigue"],
        "red_flags": ["spo2 <= 93", "spo2 < 94", "chest pressure", "breathlessness", "bluish lips", "confusion"],
        "medications": ["Paracetamol", "Adequate oral hydration"],
        "recommendations": [
            "Perform Rapid Antigen Test (RAT) or RT-PCR",
            "Monitor SpO2 and temperature twice daily",
            "Advise home isolation and mask hygiene for mild cases"
        ],
        "action_items": ["Perform RAT/RT-PCR", "Check SpO2", "Reassess in 48 hours"],
        "warning_signs": ["SpO2 <= 93% on room air", "Difficulty breathing or persistent chest pain", "Worsening fever after day 5"],
        "followup_days": 2,
        "base_risk": "MODERATE",
    },
    {
        "id": "hypertension",
        "disease_name": "Hypertension",
        "keywords": ["high bp", "blood pressure", "hypertension", "occipital headache", "dizziness", "nosebleed", "palpitations"],
        "red_flags": ["180/120", "chest pain", "weakness", "slurred speech", "visual loss", "acute breathlessness"],
        "medications": ["Amlodipine / Telmisartan (per physician prescription)"],
        "recommendations": [
            "Verify resting blood pressure on two separate occasions",
            "Advise salt restriction (< 5g/day) and DASH diet",
            "Refer immediately if BP >= 180/120 mmHg or neurological signs appear"
        ],
        "action_items": ["Record resting BP", "Check urine protein if pregnant", "Reassess BP in 7 days"],
        "warning_signs": ["BP >= 180/120 mmHg", "Severe chest pain", "Sudden facial/limb weakness or slurred speech"],
        "followup_days": 7,
        "base_risk": "MODERATE",
    },
    {
        "id": "diabetes",
        "disease_name": "Diabetes Mellitus",
        "keywords": ["frequent urination", "polyuria", "excessive thirst", "polydipsia", "blurred vision", "sugar", "diabetes", "foot numbness", "slow healing"],
        "red_flags": ["fruity breath", "confusion", "drowsiness", "sugar > 300", "hypoglycemia", "foot ulcer"],
        "medications": ["Metformin (per physician prescription)"],
        "recommendations": [
            "Check Fasting Blood Glucose, Postprandial Glucose, and HbA1c",
            "Counsel on low-glycemic diet and 30 minutes daily physical activity",
            "Screen feet and vision regularly"
        ],
        "action_items": ["Measure capillary blood glucose", "Refer to PHC for HbA1c", "Follow up in 14 days"],
        "warning_signs": ["Blood sugar > 300 mg/dL or < 70 mg/dL", "Confusion, drowsiness, or fruity breath", "Infected foot ulcer"],
        "followup_days": 14,
        "base_risk": "MODERATE",
    },
    {
        "id": "anaemia",
        "disease_name": "Anaemia",
        "keywords": ["pallor", "pale", "weakness", "fatigue", "dizzy", "shortness of breath", "anaemia", "anemia", "hemoglobin", "hb"],
        "red_flags": ["hb < 7", "resting breathlessness", "pedal edema", "syncope", "chest pain"],
        "medications": ["Iron and Folic Acid (IFA) tablets", "Albendazole 400mg deworming"],
        "recommendations": [
            "Measure Hemoglobin with digital hemoglobinometer",
            "Start IFA supplementation per Anaemia Mukt Bharat protocol",
            "Advise iron-rich diet with Vitamin C for absorption"
        ],
        "action_items": ["Test Hemoglobin", "Distribute IFA tablets", "Recheck Hb in 14-28 days"],
        "warning_signs": ["Hemoglobin < 7 g/dL", "Breathlessness at rest", "Swelling of feet or fainting"],
        "followup_days": 14,
        "base_risk": "MODERATE",
    },
]

REPORT_FIELDS = [
    "report_title", "report_type", "bp", "hr", "temp", "spo2", "weight_kg",
    "sugar_fasting", "sugar_post", "cholesterol", "hemoglobin", "creatinine",
    "symptoms", "diagnosis", "medications", "notes", "risk_level",
]


def _extract_json_object(text: str) -> Optional[Dict[str, Any]]:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return None


def _score_protocols(text: str, vitals: Optional[Dict[str, Any]] = None) -> Tuple[Dict[str, Any], float, bool]:
    lower = text.lower()
    best_proto = ICMR_PROTOCOLS[7]  # default acute diarrhea / general
    best_score = 0.0
    red_flag_hit = False

    for proto in ICMR_PROTOCOLS:
        kw_hits = sum(1 for kw in proto["keywords"] if kw in lower)
        rf_hits = sum(1 for rf in proto["red_flags"] if rf in lower)
        score = kw_hits * 1.5 + rf_hits * 3.0
        if score > best_score:
            best_score = score
            best_proto = proto
            red_flag_hit = rf_hits > 0

    # Vitals-based escalation
    if vitals:
        spo2 = vitals.get("spo2")
        if spo2 is not None and float(spo2) < 92:
            red_flag_hit = True
        temp = vitals.get("temp")
        if temp is not None and float(temp) >= 103:
            red_flag_hit = True
        hb = vitals.get("hemoglobin")
        if hb is not None and float(hb) < 7:
            red_flag_hit = True

    confidence = min(92.0, max(45.0, 48.0 + best_score * 7.5))
    return best_proto, round(confidence, 1), red_flag_hit


def _enforce_clinical_safety(result: Dict[str, Any], proto: Dict[str, Any], red_flag_hit: bool) -> Dict[str, Any]:
    """Ensure refer_to_hospital and warning_signs are never suppressed."""
    warning_signs = result.get("warning_signs") or proto["warning_signs"]
    if not isinstance(warning_signs, list) or len(warning_signs) == 0:
        warning_signs = proto["warning_signs"]

    risk = str(result.get("risk_level") or proto["base_risk"]).upper()
    if red_flag_hit:
        risk = "HIGH"

    refer = bool(result.get("refer_to_hospital", False)) or risk == "HIGH" or red_flag_hit

    return {
        "risk_level": risk,
        "diagnosis": result.get("diagnosis") or f"Suspected {proto['disease_name']}",
        "summary": result.get("summary") or f"Clinical assessment aligned with ICMR {proto['disease_name']} protocol.",
        "disease_name": result.get("disease_name") or proto["disease_name"],
        "confidence_pct": float(result.get("confidence_pct") or 72.0),
        "refer_to_hospital": refer,
        "clinical_summary": result.get("clinical_summary") or result.get("summary") or f"ICMR guideline-based evaluation for {proto['disease_name']}.",
        "recommendations": result.get("recommendations") or proto["recommendations"],
        "action_items": result.get("action_items") or proto["action_items"],
        "medications_suggested": result.get("medications_suggested") or proto["medications"],
        "warning_signs": warning_signs,
        "followup_days": int(result.get("followup_days") or proto["followup_days"]),
    }


async def _call_groq(prompt: str) -> Optional[str]:
    if not GROQ_API_KEY:
        return None
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
            json={
                "model": "llama-3.3-70b-versatile",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
            },
        )
        if resp.status_code == 200:
            return resp.json()["choices"][0]["message"]["content"]
    return None


async def _call_gemini(prompt: str, file_bytes: Optional[bytes] = None, mime_type: Optional[str] = None) -> Optional[str]:
    if not GEMINI_API_KEY:
        return None
    parts: List[Dict[str, Any]] = [{"text": prompt}]
    if file_bytes and mime_type:
        parts.append(
            {
                "inline_data": {
                    "mime_type": mime_type,
                    "data": base64.b64encode(file_bytes).decode("utf-8"),
                }
            }
        )
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={GEMINI_API_KEY}",
            json={"contents": [{"parts": parts}]},
        )
        if resp.status_code == 200:
            candidates = resp.json().get("candidates", [])
            if candidates:
                return candidates[0]["content"]["parts"][0]["text"]
    return None


async def _call_huggingface(prompt: str) -> Optional[str]:
    if not HF_API_KEY:
        return None
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3",
            headers={"Authorization": f"Bearer {HF_API_KEY}"},
            json={"inputs": prompt, "parameters": {"max_new_tokens": 512, "temperature": 0.2}},
        )
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list) and data:
                return data[0].get("generated_text", "")
    return None


async def run_diagnosis_chain(
    transcription: str,
    vitals: Optional[Dict[str, Any]] = None,
    additional_context: Optional[str] = None,
    language: str = "en",
) -> Dict[str, Any]:
    """
    4-tier LLM chain with FAISS/NumPy RAG over 12 ICMR guidelines:
    Tier 1: Groq -> Tier 2: Gemini -> Tier 3: HuggingFace -> Tier 4: Offline ICMR Rule Engine.
    """
    vs = get_vector_store()
    combined_query = f"{transcription} {additional_context or ''}".strip()
    rag_docs = vs.search(combined_query, top_k=3)
    sources = [d["filename"] for d in rag_docs]

    proto, scored_conf, red_flag_hit = _score_protocols(combined_query, vitals)

    rag_context = "\n\n".join(f"[{d['filename']}]\n{d['text']}" for d in rag_docs)
    prompt = (
        "You are Sahayak AI, an ICMR clinical decision support engine for rural ASHA workers.\n"
        f"Language: {language}\n"
        f"Patient symptoms: {transcription}\n"
        f"Vitals: {json.dumps(vitals or {})}\n"
        f"Additional context: {additional_context or 'None'}\n\n"
        f"ICMR Guidelines:\n{rag_context}\n\n"
        "Return ONLY valid JSON with keys: risk_level (LOW/MODERATE/HIGH), diagnosis, summary, "
        "disease_name, confidence_pct, refer_to_hospital (bool), clinical_summary, recommendations (list), "
        "action_items (list), medications_suggested (list), warning_signs (list), followup_days (int)."
    )

    llm_tier = "tier4_icmr_rule_engine"
    parsed: Optional[Dict[str, Any]] = None

    for tier_name, caller in (
        ("tier1_groq", lambda: _call_groq(prompt)),
        ("tier2_gemini", lambda: _call_gemini(prompt)),
        ("tier3_huggingface", lambda: _call_huggingface(prompt)),
    ):
        try:
            raw = await caller()
            if raw:
                candidate = _extract_json_object(raw)
                if candidate:
                    parsed = candidate
                    llm_tier = tier_name
                    break
        except Exception:
            continue

    if not parsed:
        parsed = {
            "risk_level": "HIGH" if red_flag_hit else proto["base_risk"],
            "diagnosis": f"Suspected {proto['disease_name']}",
            "summary": f"Matched ICMR {proto['disease_name']} protocol from symptom & vital scoring.",
            "disease_name": proto["disease_name"],
            "confidence_pct": scored_conf,
            "refer_to_hospital": red_flag_hit or proto["base_risk"] == "HIGH",
            "clinical_summary": f"Offline ICMR clinical scoring identified {proto['disease_name']} (confidence {scored_conf}%).",
            "recommendations": proto["recommendations"],
            "action_items": proto["action_items"],
            "medications_suggested": proto["medications"],
            "warning_signs": proto["warning_signs"],
            "followup_days": proto["followup_days"],
        }

    safe_out = _enforce_clinical_safety(parsed, proto, red_flag_hit)
    safe_out["sources"] = sources
    safe_out["llm_tier"] = llm_tier
    return safe_out


def _parse_report_text_fallback(text: str, filename: str) -> Dict[str, Any]:
    """Stage 2 OCR/text fallback parser for medical reports."""
    fields: Dict[str, Any] = {f: None for f in REPORT_FIELDS}
    fields["report_title"] = filename
    fields["report_type"] = "lab_report" if "lab" in text.lower() or "hb" in text.lower() else "clinical_report"

    bp_m = re.search(r"\b(\d{2,3}\s*/\s*\d{2,3})\b", text)
    if bp_m:
        fields["bp"] = bp_m.group(1).replace(" ", "")

    patterns = {
        "hr": r"(?:hr|heart rate|pulse)\s*[:\-]?\s*(\d{2,3})",
        "temp": r"(?:temp|temperature)\s*[:\-]?\s*(\d{2,3}(?:\.\d)?)",
        "spo2": r"(?:spo2|oxygen)\s*[:\-]?\s*(\d{2,3})",
        "weight_kg": r"(?:weight|wt)\s*[:\-]?\s*(\d{2,3}(?:\.\d)?)",
        "sugar_fasting": r"(?:fasting|fbs)\s*[:\-]?\s*(\d{2,3}(?:\.\d)?)",
        "sugar_post": r"(?:ppbs|post\s*prandial|rbs)\s*[:\-]?\s*(\d{2,3}(?:\.\d)?)",
        "cholesterol": r"(?:cholesterol)\s*[:\-]?\s*(\d{2,3}(?:\.\d)?)",
        "hemoglobin": r"(?:hb|hemoglobin)\s*[:\-]?\s*(\d{1,2}(?:\.\d)?)",
        "creatinine": r"(?:creatinine)\s*[:\-]?\s*(\d(?:\.\d{1,2})?)",
    }
    for key, pat in patterns.items():
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            fields[key] = float(m.group(1))

    if text.strip():
        fields["notes"] = text.strip()[:500]
        proto, conf, red_flag = _score_protocols(text, fields)
        fields["diagnosis"] = f"Suspected {proto['disease_name']}"
        fields["risk_level"] = "HIGH" if red_flag else proto["base_risk"]
        fields["symptoms"] = text.strip()[:250]
    else:
        fields["risk_level"] = "LOW"
        conf = 50.0

    return {
        "fields": fields,
        "ai_confidence": conf if text.strip() else 40.0,
        "ai_summary": f"Stage 2 text/OCR extraction completed for {filename}.",
    }


async def extract_report_fields(file_bytes: bytes, filename: str, content_type: str) -> Dict[str, Any]:
    """
    2-stage Medical Report Extraction:
    Stage 1: Multimodal LLM (Gemini) reads PDF/image natively.
    Stage 2 fallback: PDF/text OCR + structured parser.
    """
    extracted_fields: Dict[str, Any] = {f: None for f in REPORT_FIELDS}
    ai_summary = ""
    ai_confidence = 0.0
    is_ai_extracted = False

    # Stage 1: Multimodal LLM
    if GEMINI_API_KEY:
        try:
            prompt = (
                "Extract all medical report fields from this document. Return ONLY JSON with keys: "
                + ", ".join(REPORT_FIELDS)
                + ", ai_summary, ai_confidence (0-100)."
            )
            raw = await _call_gemini(prompt, file_bytes=file_bytes, mime_type=content_type or "application/pdf")
            parsed = _extract_json_object(raw or "")
            if parsed:
                for f in REPORT_FIELDS:
                    if f in parsed:
                        extracted_fields[f] = parsed[f]
                ai_summary = str(parsed.get("ai_summary") or "Extracted via multimodal LLM.")
                ai_confidence = float(parsed.get("ai_confidence") or 85.0)
                is_ai_extracted = True
        except Exception:
            is_ai_extracted = False

    # Stage 2 fallback: PDF text / OCR extraction
    if not is_ai_extracted:
        raw_text = ""
        if filename.lower().endswith(".pdf") or "pdf" in (content_type or "").lower():
            try:
                reader = PdfReader(io.BytesIO(file_bytes))
                raw_text = "\n".join(page.extract_text() or "" for page in reader.pages)
            except Exception:
                raw_text = ""
        else:
            try:
                raw_text = file_bytes.decode("utf-8", errors="ignore")
            except Exception:
                raw_text = ""

        fallback = _parse_report_text_fallback(raw_text, filename)
        extracted_fields = fallback["fields"]
        ai_summary = fallback["ai_summary"]
        ai_confidence = fallback["ai_confidence"]
        is_ai_extracted = bool(raw_text.strip())

    fields_filled = [k for k, v in extracted_fields.items() if v is not None and v != ""]
    missing_fields = [k for k in REPORT_FIELDS if k not in fields_filled]
    completion_pct = round((len(fields_filled) / len(REPORT_FIELDS)) * 100.0, 1)
    risk_level = str(extracted_fields.get("risk_level") or "LOW").upper()

    return {
        "success": True,
        "extracted": extracted_fields,
        "risk_level": risk_level,
        "ai_risk_level": risk_level,
        "ai_summary": ai_summary,
        "clinical_summary": ai_summary,
        "ai_confidence": ai_confidence,
        "is_ai_extracted": is_ai_extracted,
        "completion_pct": completion_pct,
        "fields_filled": fields_filled,
        "missing_fields": missing_fields,
        "error": None,
    }


async def run_role_chat(
    message: str,
    role: str,
    language: str,
    history: List[Dict[str, str]],
) -> Dict[str, Any]:
    vs = get_vector_store()
    rag_docs = vs.search(message, top_k=2)
    sources = [d["filename"] for d in rag_docs]
    rag_context = "\n".join(d["text"] for d in rag_docs)
    history_text = "\n".join(f"{h['sender']}: {h['message']}" for h in history[-6:])

    prompt = (
        f"You are Sahayak AI medical assistant speaking to a {role} in language '{language}'.\n"
        "Answer strictly within ICMR clinical safety bounds; always advise hospital referral for red-flag symptoms.\n"
        f"Guidelines:\n{rag_context}\n\n"
        f"Conversation history:\n{history_text}\n\n"
        f"User: {message}\nAssistant:"
    )

    reply = None
    tier = "tier4_icmr_rule_engine"
    for tier_name, caller in (
        ("tier1_groq", lambda: _call_groq(prompt)),
        ("tier2_gemini", lambda: _call_gemini(prompt)),
        ("tier3_huggingface", lambda: _call_huggingface(prompt)),
    ):
        try:
            ans = await caller()
            if ans:
                reply = ans.strip()
                tier = tier_name
                break
        except Exception:
            continue

    if not reply:
        proto, _, red_flag = _score_protocols(message)
        reply = (
            f"[{role.upper()} / {language}] Based on ICMR {proto['disease_name']} guidelines: "
            f"{'; '.join(proto['recommendations'][:2])}. "
            f"Warning signs to watch: {', '.join(proto['warning_signs'][:3])}."
        )
        if red_flag:
            reply += " URGENT: Red-flag symptoms detected — refer to hospital immediately."

    return {"reply": reply, "sources": sources, "llm_tier": tier}

