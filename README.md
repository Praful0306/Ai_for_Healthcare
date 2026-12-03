# Sahayak AI

**Offline-First Voice Triage & Referral Assistant for ASHA Health Workers**

- **Team:** DreamAlpha
- **Members:** Praful, Tejas, Zain, Sai Sudheer
- **Domain:** HealthTech – AI in Healthcare

---

## Problem Statement

ASHA (Accredited Social Health Activist) workers are often the first—and only—point of care for rural families. However, they face major operational barriers:

- Minimal clinical training and no doctor nearby
- Little or no reliable internet connectivity
- English-only, cloud-dependent digital tools

As a result, danger signs in newborns, children, and pregnant women can be missed or referred too late, while referrals remain slow and informal.

**Sahayak AI** equips every ASHA worker with an offline, Kannada-first voice triage assistant that converts spoken symptoms into a clear risk level, spoken guidance, and a ready-to-send referral.

---

## Example Use Case

> **Scenario:** An 8-month-old baby with 3 days of fever and fast breathing, in a village with no network.

1. **ASHA Visits:** Captures patient context (8-month-old baby, fever for 3 days, fast breathing).
2. **Speaks:** Taps the mic and speaks symptoms in Kannada or Hindi—no typing, no internet required.
3. **Red Alert:** Danger signs are detected, the relevant clinical guideline is cited, and care advice is spoken aloud.
4. **One-Tap Referral:** Sends a pre-filled SMS to the Primary Health Centre (PHC) or dials 108 ambulance.
5. **PHC Is Ready:** Case details reach the PHC before the family arrives; records sync to the dashboard once online.

| Without Sahayak AI | With Sahayak AI |
| --- | --- |
| Guess from memory or paper charts | Risk assessed in about a minute |
| Walk to the PHC without prior warning | One-tap referral alerts the PHC in advance |
| Lose critical hours during emergencies | PHC is prepared upon the family's arrival |

---

## Proposed Solution & Key Features

Designed as a Kannada-first mobile experience with a simple **4-step flow** (`Home` → `Speak` → `Triage` → `Refer`):

- **Voice in Kannada & Hindi:** Tap, speak, done—voice in, voice out, with no typing or English required.
- **100% Offline AI:** Runs completely on the device with zero network dependency.
- **Guideline-Based Triage:** Clear **Red / Yellow / Green** risk classification with cited clinical sources.
- **Spoken Advice:** Audio guidance tailored for low-literacy workflows.
- **One-Tap Referral:** Pre-filled SMS to the PHC and direct 108 ambulance calling.
- **Private Records:** Encrypted local storage that syncs to the PHC dashboard when connectivity returns.

---

## Technical Architecture & Stack

All inference, triage, and storage run on-device:

```text
Voice Input (Kannada / Hindi)
        │
        ▼
Speech-to-Text (faster-whisper INT8)
        │
        ▼
Danger-Sign Rule Engine
        │
        ▼
RAG: FAISS + ICMR / WHO / IMNCI Guidelines
        │
        ▼
On-Device LLM (Phi-3-mini / Llama-3.2-3B 4-bit) + Safety Check
        │
        ├──▶ Spoken Voice Advice (Indic TTS)
        ├──▶ One-Tap SMS Referral / 108 Call
        └──▶ Encrypted Local Storage (SQLite + SQLCipher) ──▶ Syncs to PHC Dashboard when online
```

### Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React PWA |
| **Backend / API** | Python + FastAPI |
| **Speech-to-Text** | `faster-whisper` (INT8) |
| **On-Device LLM** | Phi-3-mini / Llama-3.2-3B (4-bit) |
| **Clinical RAG** | FAISS over ICMR / WHO / IMNCI guidelines |
| **Text-to-Speech** | Indic TTS |
| **Database & Security** | SQLite + SQLCipher |

---

## Feasibility & Scalability

- **Works with zero network:** Core triage, voice, and referral workflows run fully offline in rural areas.
- **Speaks Kannada first:** Built around voice interaction rather than text or English literacy.
- **Grounded, not guessed:** Fixed danger-sign rules and cited guidelines drive triage decisions; the LLM is constrained to explanation.
- **Private by design:** Patient records remain encrypted on-device.
- **Near-zero cost:** Open-source stack designed to run on existing government tablets.
- **Easy to scale:** Adding a new language requires a speech pack; adding a new clinical condition requires a new guideline file; deployable through National Health Mission (NHM) tablets.

---

## Repository Structure

```text
.
├── apps/
│   ├── api/                    # FastAPI backend, Alembic migrations, authz, DB, & AI/clinical services
│   └── web/                    # React + TypeScript + Vite PWA frontend (en / hi / kn locales)
├── packages/
│   ├── clinical-rules/         # Shared clinical danger-sign rules (JSON + TypeScript engine)
│   └── contracts/              # Shared TypeScript & Python API contracts
├── infra/
│   └── cloudflare-worker/      # Cloudflare Worker edge/job infrastructure
├── .env.example                # Example environment variables for local development
├── CONTRACTS.md                # API & module contract specifications
└── SPEC.md                     # Platform specification & security rules
```

---

## Local Setup

1. **Configure environment variables:**

   Copy `.env.example` to `.env` and update values as needed (PostgreSQL URLs, JWT/edge secrets, storage, and optional voice/AI provider keys).

2. **Run the API (`apps/api`, Python >= 3.12):**

   ```bash
   cd apps/api
   uv sync
   alembic upgrade head
   uvicorn app.main:app --reload
   ```

3. **Run the Web App (`apps/web`):**

   ```bash
   cd apps/web
   pnpm install
   pnpm dev
   ```

