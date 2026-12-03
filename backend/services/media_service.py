import uuid
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from gtts import gTTS
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from ..config import GROQ_API_KEY, REFERRALS_DIR, TTS_DIR


async def transcribe_audio(file_bytes: bytes, filename: str, language: Optional[str] = None) -> Dict[str, Any]:
    """Whisper-compatible ASR supporting Kannada (kn), Hindi (hi), English (en)."""
    if GROQ_API_KEY and file_bytes:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                files = {"file": (filename or "audio.wav", file_bytes, "audio/wav")}
                data = {"model": "whisper-large-v3", "response_format": "verbose_json"}
                if language:
                    data["language"] = language
                resp = await client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                    files=files,
                    data=data,
                )
                if resp.status_code == 200:
                    payload = resp.json()
                    return {
                        "text": payload.get("text", ""),
                        "duration": float(payload.get("duration") or 0.0),
                        "language": payload.get("language") or language or "en",
                        "engine": "groq-whisper-large-v3",
                    }
        except Exception:
            pass

    # Offline fallback when no external ASR key is configured
    detected_lang = language or "en"
    approx_duration = round(max(0.5, len(file_bytes) / 32000.0), 2) if file_bytes else 0.0
    return {
        "text": "",
        "duration": approx_duration,
        "language": detected_lang,
        "engine": "offline-whisper-stub",
    }


def synthesize_tts(text: str, language: str = "en") -> Dict[str, str]:
    """Generate spoken audio file in en/hi/kn and return file path."""
    lang_map = {"en": "en", "hi": "hi", "kn": "kn"}
    tts_lang = lang_map.get(language, "en")
    file_id = uuid.uuid4().hex[:12]
    mp3_path = TTS_DIR / f"tts_{tts_lang}_{file_id}.mp3"

    try:
        tts = gTTS(text=text, lang=tts_lang)
        tts.save(str(mp3_path))
        return {"file_path": str(mp3_path), "filename": mp3_path.name, "language": tts_lang, "engine": "gtts"}
    except Exception:
        # Offline silent WAV fallback so endpoint always returns a valid audio file path
        wav_path = TTS_DIR / f"tts_{tts_lang}_{file_id}.wav"
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(16000)
            wf.writeframes(b"\x00\x00" * 8000)
        return {"file_path": str(wav_path), "filename": wav_path.name, "language": tts_lang, "engine": "offline-wav-fallback"}


def generate_referral_pdf(
    referral_id: int,
    patient_name: str,
    patient_age: int,
    patient_gender: str,
    village: Optional[str],
    district: Optional[str],
    diagnosis: str,
    recommendations: List[str],
    referring_doctor: str,
    referred_to: str,
    notes: Optional[str],
) -> Path:
    """Generate a PDF referral letter and return its file path."""
    pdf_path = REFERRALS_DIR / f"referral_{referral_id}.pdf"
    c = canvas.Canvas(str(pdf_path), pagesize=A4)
    width, height = A4

    y = height - 60
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, "SAHAYAK AI — CLINICAL REFERRAL LETTER")
    y -= 28

    c.setFont("Helvetica", 11)
    lines = [
        f"Referral ID: {referral_id}",
        f"Patient: {patient_name} ({patient_age} yrs, {patient_gender})",
        f"Location: {village or 'N/A'}, {district or 'N/A'}",
        f"Referring Clinician / ASHA: {referring_doctor}",
        f"Referred To: {referred_to}",
        "",
        f"Provisional Diagnosis: {diagnosis}",
        "",
        "Recommendations:",
    ]
    for line in lines:
        c.drawString(50, y, line)
        y -= 18

    for rec in recommendations:
        c.drawString(65, y, f"- {rec}")
        y -= 16

    if notes:
        y -= 10
        c.drawString(50, y, f"Clinical Notes: {notes[:120]}")

    c.showPage()
    c.save()
    return pdf_path

