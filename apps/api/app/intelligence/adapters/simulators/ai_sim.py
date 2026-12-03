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
    q = query.strip().lower()
    if any(w in q for w in ("hello", "hi ", "hey", "namaste", "namaskara", "ನಮಸ್ಕಾರ", "नमस्ते")):
        greetings: dict[Lang, str] = {
            "en": (
                "Namaskara! I heard you clearly. Tell me how you feel today, or ask about "
                "your appointments, medicines, ASHA visits, or symptom check."
            ),
            "kn": (
                "ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಮಾತು ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಿತು. ಇಂದು ನಿಮ್ಮ ಆರೋಗ್ಯ ಹೇಗಿದೆ ತಿಳಿಸಿ, "
                "ಅಥವಾ ಭೇಟಿಗಳು, ಔಷಧಿ ಮತ್ತು ಆಶಾ ಭೇಟಿಯ ಬಗ್ಗೆ ಕೇಳಿ."
            ),
            "hi": (
                "नमस्ते! मैंने आपकी बात सुन ली है। बताएं आज आप कैसा महसूस कर रहे हैं, "
                "या अपने अपॉइंटमेंट, दवाइयों या आशा विज़िट के बारे में पूछें।"
            ),
        }
        return greetings.get(language, greetings["en"])

    docs = search_guidelines(query, top_k=1)
    if docs:
        topic = docs[0].title.replace("ICMR Guideline:", "").strip()
        templates: dict[Lang, str] = {
            "en": (
                f"Regarding '{query.strip()}' (ICMR {topic} guidance): stay hydrated, monitor "
                "warning signs closely, and consult your ASHA or PHC doctor for full evaluation."
            ),
            "kn": (
                f"'{query.strip()}' ಕುರಿತು ({topic} ICMR ಮಾರ್ಗಸೂಚಿ): ಸಾಕಷ್ಟು ನೀರು ಕುಡಿಯಿರಿ, "
                "ಅಪಾಯದ ಲಕ್ಷಣಗಳನ್ನು ಗಮನಿಸಿ ಮತ್ತು ನಿಮ್ಮ ASHA ಅಥವಾ PHC ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ."
            ),
            "hi": (
                f"'{query.strip()}' के संदर्भ में ({topic} ICMR दिशानिर्देश): पर्याप्त पानी पिएं, "
                "खतरे के लक्षणों पर ध्यान दें और अपनी ASHA दीदी या PHC डॉक्टर से परामर्श लें।"
            ),
        }
        return templates.get(language, templates["en"])

    fallback: dict[Lang, str] = {
        "en": (
            f'I received your question: "{query.strip()}". Monitor your vitals and symptoms, '
            "rest well, and reach out to your ASHA worker or PHC doctor if symptoms worsen."
        ),
        "kn": (
            f"ನಿಮ್ಮ ಪ್ರಶ್ನೆ \"{query.strip()}\" ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಆರೋಗ್ಯ "
            "ಗಮನಿಸಿ ಮತ್ತು ತೊಂದರೆ ಹೆಚ್ಚಾದರೆ ನಿಮ್ಮ ASHA ಕಾರ್ಯಕರ್ತೆ ಅಥವಾ PHC ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ."
        ),
        "hi": (
            f"आपका सवाल \"{query.strip()}\" मिल गया है। कृपया अपने स्वास्थ्य पर ध्यान दें "
            "और परेशानी बढ़ने पर अपनी ASHA कार्यकर्ता या PHC डॉक्टर से संपर्क करें।"
        ),
    }
    return fallback.get(language, fallback["en"])
