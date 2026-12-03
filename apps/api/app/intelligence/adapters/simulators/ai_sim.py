"""Deterministic STT, TTS, and RAG-grounded LLM simulators for AI_MODE=simulate."""

from __future__ import annotations

from app.contracts.schemas import Lang
from app.intelligence.clinical.rag import search_guidelines

# Minimal valid silent MP3 frame sequence for browser/test playback in simulate mode.
_SIMULATED_MP3_BYTES = (
    b"ID3\x03\x00\x00\x00\x00\x00\x00" + (b"\xff\xfb\x90\x64" + b"\x00" * 413) * 2
)


def simulate_stt(audio_bytes: bytes, *, language: Lang) -> str:
    """Return a deterministic transcript in the requested language."""
    if not audio_bytes:
        return ""
    defaults: dict[Lang, str] = {
        "kn": "ನನ್ನ ಮುಂದಿನ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಯಾವಾಗ?",
        "hi": "मेरा अगला अपॉइंटमेंट कब है?",
        "en": "When is my next appointment?",
    }
    return defaults.get(language, defaults["en"])


def simulate_tts(text: str, *, language: Lang) -> bytes:
    """Return lightweight valid MP3 bytes for simulated TTS playback."""
    _ = (text, language)
    return _SIMULATED_MP3_BYTES


def simulate_llm_reply(query: str, *, language: Lang) -> str:
    """Return a concise guideline-grounded response in the user's language."""
    docs = search_guidelines(query, top_k=1)
    if docs:
        topic = docs[0].title.replace("ICMR Guideline:", "").strip()
        templates: dict[Lang, str] = {
            "en": (
                f"Based on ICMR guidance on {topic}: stay hydrated, monitor warning signs, "
                "and consult your ASHA or PHC doctor for proper evaluation."
            ),
            "kn": (
                f"{topic} ಕುರಿತು ICMR ಮಾರ್ಗಸೂಚಿ ಪ್ರಕಾರ: ಸಾಕಷ್ಟು ನೀರು ಕುಡಿಯಿರಿ, "
                "ಅಪಾಯದ ಲಕ್ಷಣಗಳನ್ನು ಗಮನಿಸಿ ಮತ್ತು ನಿಮ್ಮ ASHA ಅಥವಾ PHC ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ."
            ),
            "hi": (
                f"{topic} पर ICMR दिशानिर्देश के अनुसार: पर्याप्त पानी पिएं, खतरे के लक्षणों "
                "पर ध्यान दें और सही जांच के लिए अपनी ASHA या PHC डॉक्टर से मिलें।"
            ),
        }
        return templates.get(language, templates["en"])

    fallback: dict[Lang, str] = {
        "en": (
            "Please monitor your health, stay hydrated, and talk to your ASHA worker or "
            "nearest PHC doctor if you feel unwell."
        ),
        "kn": (
            "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಆರೋಗ್ಯವನ್ನು ಗಮನಿಸಿ, ನೀರು ಕುಡಿಯಿರಿ ಮತ್ತು ತೊಂದರೆಯಿದ್ದರೆ "
            "ನಿಮ್ಮ ASHA ಕಾರ್ಯಕರ್ತೆ ಅಥವಾ PHC ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ."
        ),
        "hi": (
            "कृपया अपने स्वास्थ्य पर ध्यान दें, पर्याप्त पानी पिएं और परेशानी होने पर "
            "अपनी ASHA दीदी या नजदीकी PHC डॉक्टर से बात करें।"
        ),
    }
    return fallback.get(language, fallback["en"])
