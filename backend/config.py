import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

DATABASE_URL = os.getenv("SAHAYAK_DATABASE_URL", f"sqlite:///{BASE_DIR / 'sahayak.db'}")
JWT_SECRET = os.getenv("SAHAYAK_JWT_SECRET", "sahayak-local-dev-secret-change-in-prod")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("SAHAYAK_JWT_EXPIRE_HOURS", "24"))

FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
HF_API_KEY = os.getenv("HF_API_KEY", "")

EPIDEMIC_THRESHOLD = int(os.getenv("SAHAYAK_EPIDEMIC_THRESHOLD", "3"))
RATE_LIMIT_REQUESTS = int(os.getenv("SAHAYAK_RATE_LIMIT_REQUESTS", "600"))
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("SAHAYAK_RATE_LIMIT_WINDOW_SECONDS", "60"))

ICMR_DIR = BASE_DIR / "icmr_guidelines"
STORAGE_DIR = BASE_DIR / "storage"
REFERRALS_DIR = STORAGE_DIR / "referrals"
TTS_DIR = STORAGE_DIR / "tts"
UPLOADS_DIR = STORAGE_DIR / "uploads"

for d in (STORAGE_DIR, REFERRALS_DIR, TTS_DIR, UPLOADS_DIR):
    d.mkdir(parents=True, exist_ok=True)

