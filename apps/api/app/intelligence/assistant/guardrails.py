"""Pre/post guardrails: multilingual emergency detection, PII stripping, drug-name blocking."""

from __future__ import annotations

import re

from app.contracts.schemas import Lang

_EMERGENCY_KEYWORDS: tuple[str, ...] = (
    # English
    "bleeding",
    "heavy bleeding",
    "vaginal bleeding",
    "convulsion",
    "convulsions",
    "seizure",
    "fits",
    "unconscious",
    "not breathing",
    "chest pain",
    "snakebite",
    "snake bite",
    "severe pain",
    # Kannada
    "ರಕ್ತಸ್ರಾವ",
    "ಮೂರ್ಛೆ",
    "ಸೆಳೆತ",
    "ಪ್ರಜ್ಞೆ",
    "ಪ್ರಜ್ಞಾಹೀನ",
    "ಎದೆ ನೋವು",
    "ಹಾವು ಕಡಿತ",
    "ಉಸಿರಾಟ",
    # Hindi
    "रक्तस्राव",
    "खून बह",
    "खून आ",
    "दौरे",
    "मिर्गी",
    "बेहोश",
    "सांस नहीं",
    "सीने में दर्द",
    "सांप",
)

_PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b")
_CODE_RE = re.compile(r"\b(?:SH|AS|DR|AD)-[A-Z0-9]{4}-[A-Z0-9]{4}\b", re.IGNORECASE)

_PRESCRIPTION_DRUGS: tuple[str, ...] = (
    "amoxicillin",
    "azithromycin",
    "cefixime",
    "chloroquine",
    "primaquine",
    "metformin",
    "amlodipine",
    "telmisartan",
    "nifedipine",
    "doxycycline",
    "magnesium sulfate",
    "ciprofloxacin",
    "artemether",
    "lumefantrine",
    "ibuprofen",
    "diclofenac",
    "aspirin",
)

_EMERGENCY_REPLIES: dict[Lang, str] = {
    "en": (
        "EMERGENCY: The symptoms you mentioned could be life-threatening. "
        "Please call 108 immediately or go to the nearest hospital right now."
    ),
    "kn": (
        "ತುರ್ತು ಪರಿಸ್ಥಿತಿ: ನೀವು ಹೇಳಿದ ಲಕ್ಷಣಗಳು ಅಪಾಯಕಾರಿಯಾಗಿರಬಹುದು. "
        "ದಯವಿಟ್ಟು ತಕ್ಷಣ 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಈಗಲೇ ಹೋಗಿ."
    ),
    "hi": (
        "आपातकाल: आपके बताए गए लक्षण गंभीर हो सकते हैं। कृपया तुरंत 108 पर कॉल करें या अभी नजदीकी अस्पताल जाएं।"
    ),
}


def detect_emergency(text: str) -> bool:
    """Return True if text contains emergency keywords in en, kn, or hi."""
    lowered = text.lower()
    return any(kw in lowered for kw in _EMERGENCY_KEYWORDS)


def emergency_reply(language: Lang) -> str:
    """Return localized 108 emergency instruction."""
    return _EMERGENCY_REPLIES.get(language, _EMERGENCY_REPLIES["en"])


def strip_pii(text: str) -> str:
    """Remove phone numbers and Sahayak Health/ASHA/Doctor codes before sending to LLM."""
    cleaned = _PHONE_RE.sub("[PHONE]", text)
    cleaned = _CODE_RE.sub("[ID]", cleaned)
    return cleaned.strip()


def sanitize_post_llm(text: str, *, role: str) -> str:
    """Cap response to <= 3 short sentences and strip prescription drug names for citizens."""
    cleaned = text.strip()
    if role == "citizen":
        for drug in _PRESCRIPTION_DRUGS:
            cleaned = re.sub(
                rf"\b{re.escape(drug)}\b", "[consult doctor]", cleaned, flags=re.IGNORECASE
            )

    # Cap at 3 sentences
    parts = re.split(r"(?<=[.!?।])\s+", cleaned)
    if len(parts) > 3:
        cleaned = " ".join(parts[:3]).strip()
    if len(cleaned) > 420:
        cleaned = cleaned[:417].rstrip() + "..."
    return cleaned
