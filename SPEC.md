# Sahayak AI — Product & Engineering Specification

**Version:** 2.0 · **Date:** 2026-12-03 · **Owner:** Shreyas Banakar
**Status:** DRAFT. Waiting for approval. No code is written until it is approved.
**Location:** `GMIT/sahayak-ai/SPEC.md`. A copy is kept in the claude.ai Project "sahayak AI".
**Reference only:** `GMIT/DreamAlpha_For_idea2impact.-main (1).zip`. It is never edited or built on (see §2).

> **What changed in v2.0**
> - Hosting is now Cloudflare + Render + Neon (Postgres and Object Storage).
> - Phone voice agent is OmniDimension, with a strict budget guard.
> - Speech-to-text is Sarvam; text-to-speech is Sarvam Bulbul.
> - Each user's language is captured at profile creation and drives the UI, AI chat and calls.
> - New AI automation engine for bookings and reminders.
> - New access model: ASHA-generated patient access codes give a doctor 24-hour access.
> - Referral packets carry the full history.
> - Leak-proof access control enforced by both the app and Postgres Row-Level Security.
> - A "use / don't use" decision table with evidence.
> - Build order: **Part A online, complete and robust → Part B offline-first.**

---

## 0. Rules for every builder (human or AI)

1. This file is the **single source of truth**. If code and spec disagree, the spec wins. Update the spec first (§27 changelog), then the code.
2. Build in phase order (§24). A phase starts only after the previous phase's acceptance tests pass.
3. Before writing any module, write three answers in the PR description: *Why must this code exist? What is the smallest version that meets the spec? What breaks if it is wrong?*
4. **No silent failures.** Never write `except: pass`. Catch specific errors, log them with `request_id`, and either recover as documented or return a typed error (§15.2).
5. **One way to do each thing:** one auth system, one DB layer, one rules engine, one notification pipeline, one voice adapter.
6. Every API route declares a response model and an authorization dependency. Tests enforce this (§21.3).
7. Secrets live only on the server, as environment variables. The frontend bundle contains **zero** private keys.
8. Clinical logic lives only in `packages/clinical-rules`.
9. AI assists and never decides alone. Deterministic red-flag rules set the risk floor, and the LLM can never lower it.
10. Patient data access is checked **twice**: once by the app policy layer and once by Postgres RLS (§8). Both must allow it.
11. Every paid external call (voice, STT, TTS, LLM, OCR) goes through a **budget- and feature-gated adapter**. Tests use simulators, never real money.
12. Keep files under 300 lines and functions under 50 lines.

---

## 1. Executive summary

Sahayak AI is a multilingual (Kannada, Hindi, English) rural health platform. It connects **citizens/patients, ASHA workers, doctors (government and verified private) and admins** in one closed care loop. AI automation does the routine work: booking appointments, reminding patients about doctor and ASHA visits, chasing missed visits, and escalating unanswered referrals. The goal is that ASHAs and doctors spend their time on care, not coordination.

| Actor | Gets |
|---|---|
| **ASHA** | Daily auto-generated work plan; household and patient registers; guided visits with instant rule-based triage; maternal and child trackers; **one-tap referral that auto-books the doctor and builds a full-history referral packet**; **patient access codes** for doctors; monthly report; AI voice assistant in her language |
| **Doctor** | Referral inbox with the full history and the reason; triage review queue; 24-hour patient access via code; patient 360° view including all ASHA-collected records; e-prescription; follow-ups that become ASHA tasks automatically; AI-managed appointment confirmations |
| **Citizen** | Health ID card; records and vitals; talk to the AI in their own language (voice); book verified doctors; automated reminders (push, in-app, and a phone call when needed); share-code control; access log |
| **Admin** | Doctor verification; ASHA credential issuance; master data; voice-budget centre; automation monitor; outbreak alerts; audit log |

Build order: **Part A** delivers the complete online product, robust and demo-ready. **Part B** then adds full offline-first operation on top of the same architecture. Part A is designed so Part B is *additive*, with no rewrite (UUIDv7 IDs, version columns and a change-log exist from day one).

---

## 2. Reference codebase audit (summary of v1.0 findings, still valid)

The zip (`DreamAlpha_For_idea2impact`) contains:
- a FastAPI + SQLite backend (~10k LOC)
- a React 19 frontend (~20k LOC)
- a duplicate legacy HTML frontend (~13k LOC)
- 12 ICMR guideline summaries

**Critical issues — never repeat these:**
1. Live keys committed in `sahayak-frontend/.env.production`, and the Omnidim API key compiled into the browser bundle. **Rotate the Omnidim key, the Supabase keys and the Make.com webhook URLs.**
2. Unauthenticated `POST /admin/save-env` rewrites the server `.env`.
3. The client chooses its own role at registration, so anyone can become a "doctor" or "asha".
4. Patient data is exposed without auth: `/patients/{id}/full` (it even returns the share code), `/vapi/patient-data/{id}`, and `/patient/{id}/reports` when no token is sent.
5. Unauthenticated voice webhooks (`/omnidim/tool-call`, `/retell/tool-call`) can register patients and book slots.
6. Open SMS relay (`/sms/send`).
7. The JWT secret is random per process, so everyone is logged out on restart.
8. The CORS wildcard `*.vercel.app` is combined with credentials.
9. ASHA maternal, immunization and reminder pages are localStorage-only (never persisted).
10. A naive offline replay queue with no idempotency.
11. No tests.
12. The README claims (NPU 4.2 W / 180 ms, "no cloud") are not backed by code.

**Ported:**
- the 12-disease knowledge base (`disease_engine.py`)
- vital ranges and red flags (`clinical_engine.py`)
- symptom regex patterns (`localDiagnose.ts`)
- the guideline corpus (`data/*.txt`)
- the Kannada safety disclaimer
- UI concepts (risk badge, health-score ring)
- the report-extraction prompt idea, now with a human confirm step

**Dropped:** the legacy frontend, Firebase/Supabase auth, the legacy JWT, VAPI/Retell, Make.com, Bedrock, the fake NPU service, key-rotation pools, three.js/GSAP/lottie, the BLE watch, Lambda, and demo-mode branches inside production pages.

---

## 3. Technology decisions: what we use and what we don't (with evidence)

Facts were checked on 2026-12-03 against vendor docs. **Re-check prices and limits at setup time.**

### 3.1 Platform

| Need | ✅ USE | Why (evidence) | ❌ DON'T USE / ⚠ notes |
|---|---|---|---|
| Frontend hosting | **Cloudflare Workers with Static Assets** (the Pages successor; Pages is also acceptable) | Free, global CDN. The same Worker can proxy `/api/*` to Render, which makes the API **same-origin** (cookies just work, no CORS) even on a `*.workers.dev` URL with no custom domain. | Vercel: works too, but adds a second vendor for nothing. Keep it only as a fallback. |
| API hosting | **Render web service (Docker, Python 3.12)** | Full CPython, so the native wheels (psycopg, argon2) and normal threading work. | **Free tier spins down after 15 min idle; the first request then takes about a minute.** That's unacceptable for live voice-tool calls and reminders → use the **Starter plan (~$7/mo, no spin-down) from demo week onward**. Render warns that keep-alive pinging free services is abuse, so **we don't do it**. The free filesystem is ephemeral, so files are never stored on disk. |
| API on Cloudflare Python Workers | — | — | ❌ Python Workers (Pyodide) support FastAPI, but our sync psycopg driver, argon2 C-extension and long background work are not guaranteed there. It would force a rewrite and add risk. |
| Database | **Neon Postgres (Free plan)** | 1 GB storage per project, 100 CU-hours compute per month, scale-to-zero after 5 min, branching, no card needed. | Keep the compute small (max 0.25–0.5 CU). `/health` must **not** touch the DB, otherwise it keeps Neon awake and burns CU-hours. Use the **pooled** URL for the app and the **direct** URL for migrations. |
| File/object storage | **Neon Object Storage** (S3-compatible, 5 GB/project free, presigned URLs) | It's in the same Neon project, so there's one credential. boto3 works with `endpoint_url` and path-style addressing. | ⚠ It is **beta**. Our storage adapter is plain S3, so switching to **Cloudflare R2** (10 GB/month free, zero egress) is a config change, not a code change. |
| Scheduled jobs | **Cloudflare Cron Triggers** (in the same Worker) → `POST /api/v1/internal/jobs/{job}` (HMAC-signed) | Free, reliable, and runs even when no user is online. Each trigger does real work, so it is not a keep-alive. | APScheduler inside the API (not reliable on a sleeping or multi-instance host). Render Cron (adds cost). Celery or Redis (unneeded). |
| Bot protection | **Cloudflare Turnstile** on signup, login and voice-assistant start | Free, invisible CAPTCHA | reCAPTCHA (extra tracking) |
| Auth | **Our own FastAPI auth** (argon2id + Google ID token + rotating refresh cookie) | It must model admin-issued ASHA credentials, doctor verification states and the offline PIN. | ❌ Neon Managed Better Auth, Firebase, Supabase Auth. A third-party identity store fights our role/verification model. |

### 3.2 Voice, speech and AI models

| Need | ✅ USE | Evidence | ❌ DON'T USE (and why) |
|---|---|---|---|
| **Phone calls** (reminders, bookings, follow-ups) | **OmniDimension** voice agents. One agent, outbound only in Part A. | Supports Kannada and Hindi. The dispatch API takes `call_context`, `metadata` (returned in the post-call webhook) and `__languages` (per-call language, so we set the patient's language). Post-call webhook includes summary, sentiment and extracted variables. Custom API tools let the agent call our endpoints mid-call. | Omnidim **web widget** in the app (burns call minutes; we use the cheaper in-app pipeline instead). **Inbound calls in Part A:** needs a paid number and an always-warm API. Phase later. |
| **Budget reality** | Free plan ≈ **$0.063/min**. New accounts get ~20 free minutes. Minimum top-up $20 (₹1,900 + GST in India). Phone numbers are billed separately (from $5/month). 1 concurrent channel. | **₹10 of credit ≈ 1.5–2 minutes of talk time, which is about one short call.** So: all automation is built and tested in **simulate mode**; real dialling is reserved for the live demo, to allow-listed numbers only, through the budget guard (§12.7). | Never dial seed or demo numbers. Never let a loop dial. |
| **Speech-to-text (in-app)** | **Sarvam AI STT (Saaras model, latest)** | Built for 22 Indian languages including Kannada, code-mixing, ~₹30/hour of audio, free signup credits. | — |
| STT fallback | **AssemblyAI** (en/hi only) | Hindi is supported on its flagship models. Kannada is only on Universal-2 (99 languages, lower accuracy tier). | Not primary for Kannada. |
| "Swavaram AI" | — | No such provider found. This spec assumes you meant **Sarvam AI**. | — |
| **Text-to-speech (in-app)** | **Sarvam Bulbul v3** | 11 Indian languages including Kannada, 30+ voices, ~₹30 per 10k characters. **Rules-engine advice is pre-generated and cached** (§13.4), so repeated phrases cost nothing and later play offline. | — |
| TTS fallback | Browser `speechSynthesis` | Free; uses the device's voices | Quality varies; Kannada voice is often missing. |
| **Haru-4B** (speech-to-speech) | ❌ | Full-duplex, Apache-2.0, but its 9 primary languages are en/es/pt/de/fr/zh/ja/ru/ko (**no Hindi or Kannada**), and it needs an NVIDIA GPU with ~12 GB. | Our hosts have no GPU, and it doesn't cover our languages. Revisit if an Indic version appears. |
| **Libra-TTS** (0.3B) | ❌ (v1) | 16 languages including Hindi, Apache-2.0, ONNX on CPU, but **no Kannada**. | Missing our primary language. A future option: offline Hindi on a server. |
| **tiny-voca** (4.5M) | ❌ (v1) | Tiny, runs in the browser, but **English only** (2 American voices). | Doesn't serve our users. A possible later experiment for offline English. |
| **Ming-3.0-tts** | ❌ | Open (MIT), but its languages are zh/en/de/es/fr/ko/ja and it needs a 2–4 GB GPU. | No Indian languages, needs a GPU. |
| **LLM** (explanations, assistant replies) | **Sarvam-105B** (Indic-native) → fallback **Gemini Flash** | One Indic vendor for STT, TTS and LLM. Very low per-token price (check the dashboard). | Multi-key rotation pools, Bedrock, Groq (removed to reduce vendors; optional later). |
| **OCR of reports** | **Gemini Flash** (multimodal) with a JSON schema, plus a **human confirm** step | Strong structured extraction | Tesseract/EasyOCR on the server (RAM-heavy). |
| RAG | Postgres full-text search over the guideline corpus | No torch dependency, fits 512 MB | FAISS + sentence-transformers |
| SMS / WhatsApp | ❌ in Part A | SMS needs DLT registration and costs money. WhatsApp via Omnidim needs a paid plan. | Later adapters |

### 3.3 Cost guardrails (Part A target: about ₹0 plus Render Starter during demo week)
- Neon: free. Object storage: free (beta) or R2 free. Cloudflare: free. Render: free during dev, Starter during demo week.
- Paid APIs are each gated by a monthly cap env variable: `*_MONTHLY_CAP_INR` (STT, TTS, LLM, OCR) and `VOICE_TOTAL_MINUTES_CAP`. When a cap is reached, the feature degrades gracefully (text-only, rules-only, or a non-voice channel) and the admin sees an alert.

---

## 4. Users, roles and identity

### 4.1 Roles

| Role | Account creation | Login |
|---|---|---|
| `admin` | CLI only (`sahayak create-admin`) | Username/email + password + TOTP |
| `doctor` | Self-apply (Google/email) or admin invite → **must be APPROVED** by an admin | Google or email + password |
| `asha` | **Admin only.** System-generated ASHA ID + one-time temporary password on a printable slip | ASHA ID + password (offline PIN in Part B) |
| `citizen` | Self-signup | Google or email + password |

A **patient** is a health record. A citizen owns their own record plus dependents. An ASHA can register patients who have no phone, and those patients can later be linked to a citizen account.

### 4.2 Unique identifiers

All primary keys are UUIDv7. Public codes carry a check character.

| Entity | Format | Notes |
|---|---|---|
| Patient Health ID | `SH-XXXX-XXXX` | Crockford Base32 + check character; QR on the Health Card |
| ASHA ID | `AS-NNNN-NNNN` | Digits only (keypad-friendly) + Luhn check |
| Doctor ID | `DR-XXXX-XXXX` | Publicly verifiable at `/verify/DR-…` |
| Admin ID | `AD-XXXX-XXXX` | Internal |
| Username | `[a-z0-9_.]{3,20}`, case-insensitive unique, with a reserved-word list | Citizens and doctors |
| **Patient Access Code** | `XXXX-XXXX` (8 Crockford chars, 40 bits) | Single-use; §8.4 |

### 4.3 Language and contact preferences (captured at profile creation)

Every user and every patient record gets a `preferences` block. It is set during onboarding (citizen), during patient registration (ASHA), or by the user later:

| Field | Values | Drives |
|---|---|---|
| `preferred_language` | `kn` \| `hi` \| `en` (extensible to the other Sarvam/Omnidim languages) | UI locale, AI assistant language (STT hint, LLM reply language, TTS voice), Omnidim `__languages` (e.g. `["Kannada","English"]`), reminder templates |
| `has_smartphone` | bool | Channel choice for reminders (push vs call vs ASHA) |
| `allow_ai_calls` | bool (explicit opt-in checkbox, consent text shown in the chosen language) | Voice calls allowed or not |
| `call_window` | e.g. `09:00–19:00` (default) | Calls only inside this window and the global quiet hours |
| `voice_gender_pref` | female \| male \| none | TTS/agent voice choice |
| `phone` | E.164 | Calls; validated as an Indian mobile format |

The onboarding screen asks *"Which language should Sahayak speak with you?"* with large buttons (ಕನ್ನಡ / हिन्दी / English) **first**. The rest of onboarding then switches to that language.

### 4.4 Onboarding flows
- **Admin bootstrap:** CLI prints a temporary password → forced password change + TOTP enrolment.
- **ASHA issuance:** admin creates one ASHA or imports a CSV → the server generates the ASHA ID and temporary password (argon2 hash stored) → the plaintext is shown **once** on a printable PDF slip in kn/hi/en → at first login the ASHA must change the password → she picks her language.
- **Doctor:** signs up → application (registration number, council, qualification, specialization, practice type GOVT/PRIVATE, facility, languages, documents) → `PENDING` screen only → the admin verifies with a checklist (number matches certificate, name matches ID, checked on the NMC/state council register, facility valid) → `APPROVED` or `REJECTED` (reason required) → a Verified badge and a public verification page. Govt doctors can be fast-tracked by admin invite.
- **Citizen:** Google/email (+ Turnstile) → language picker → username (live availability check) → profile (name, date of birth or age, sex, phone, village, smartphone yes/no, AI-call consent) → Health ID issued → Health Card shown.

### 4.5 Sessions
- **Access JWT:** 15 min, held in memory only. Claims `sub`, `role`, `sid`, `ver`. The user row is re-checked each request (status, `token_version`), so a deactivated user is blocked immediately.
- **Refresh token:** 256-bit random value, stored hashed, `httpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` cookie, rotated on every use, with reuse detection. Lifetimes: ASHA 30 days, doctor/citizen 14 days, admin 12 h.
- **Same-origin by design:** the Cloudflare Worker serves the web app and proxies `/api/*`.
- argon2id passwords. Lockout after 5 failures in 15 min. Rate limits (§19).

---

## 5. Scope

**Part A — online, complete (MUST):**
- Identity and admin.
- ASHA core (households, patients, visits, triage, maternal, immunization, tasks, surveillance, monthly report).
- Referrals with packets.
- Access codes and 24-hour grants.
- Doctor workflows (review queue, referral inbox, patient 360°, consultation + prescription, availability and appointments).
- Citizen app.
- **Automation engine plus reminders.**
- **Omnidim voice calls** (simulate + live, budget-guarded).
- **In-app multilingual AI assistant** (Sarvam STT → LLM → Bulbul TTS).
- Clinical rules engine, LLM explanation, OCR with confirm.
- Outbreak alerts. Admin voice and automation centre.
- i18n kn/hi/en. Installable PWA (online).

**Part B — offline-first (MUST, after Part A is accepted):**
- Dexie local DB, outbox and sync protocol.
- Offline triage.
- PIN lock.
- Offline Health Card / records cache.
- Pre-cached advice audio.
- Background sync.
- Offline end-to-end and chaos tests.

**Later (roadmap):** ABDM/ABHA linking, inbound voice line, SMS/WhatsApp adapters, teleconsult video, district-scoped admins, IndexedDB encryption with a PIN-derived key.

---

## 6. Architecture

```
                         ┌──────────────── Cloudflare ────────────────┐
 Browser / Android PWA ─▶│ Worker: static assets (React app)          │
 (React 19 + TS)         │        /api/*  → proxy → Render API        │
                         │ Cron Triggers → /api/v1/internal/jobs/*    │
                         │ Turnstile                                  │
                         └───────────────────────┬────────────────────┘
                                                 ▼
                    ┌──────────── Render (Docker, FastAPI) ────────────┐
                    │ modules: auth · admin · doctors · asha · patients│
                    │ encounters · triage · maternal · immunization ·  │
                    │ referrals · access · appointments · consults ·   │
                    │ tasks · surveillance · automation · notify ·     │
                    │ voice · assistant · files · audit · sync(PartB)  │
                    │ authz/policies.py  +  Postgres RLS session vars  │
                    └───┬───────────────┬──────────────┬───────────────┘
                        ▼               ▼              ▼
              Neon Postgres     Neon Object       External adapters (gated):
              (RLS, FTS,        Storage (S3)      OmniDimension (calls)
               change_log)      ⇄ R2 fallback     Sarvam (STT/TTS/LLM)
                                                  Gemini (OCR, LLM fallback)
                                                  Web Push (VAPID)
```

**Key decisions (ADR summary):**
- Python 3.12 + FastAPI + **sync** SQLAlchemy 2 + psycopg 3. Plain `def` endpoints, so fewer async pitfalls.
- Alembic migrations. Pydantic v2.
- React 19 + Vite + TS strict + Tailwind v4 + shadcn/ui + TanStack Query + React Router + i18next + Recharts.
- Typed API client generated from OpenAPI (`openapi-typescript` + `openapi-fetch`).
- snake_case API payloads.
- A data-driven JSON clinical ruleset with Python and TS interpreters and shared golden test vectors.

**Neon specifics:**
- Pooled connection string for the app with psycopg `prepare_threshold=None`, which is safe with PgBouncer transaction pooling.
- SQLAlchemy pool size 5, `pool_pre_ping=True`, `connect_timeout=10` (the first query after scale-to-zero takes a moment).
- Direct (non-pooled) URL for Alembic.
- All session settings are transaction-local (`set_config(..., true)`).

---

## 7. Repository layout

```
GMIT/sahayak-ai/
├── SPEC.md · README.md · .env.example · docker-compose.yml (local postgres:17 + minio for S3 tests)
├── .github/workflows/ci.yml
├── infra/
│   └── cloudflare-worker/          ← wrangler.jsonc, src/index.ts (static assets + /api proxy + cron → jobs)
├── packages/clinical-rules/        ← rules.json, schema.json, vectors/, ts/engine.ts, tts-manifest.json
├── apps/api/
│   ├── pyproject.toml (uv) · alembic/ · Dockerfile · render.yaml
│   └── app/
│       ├── main.py · cli.py
│       ├── core/        config, security, ids, errors, logging, ratelimit, time, crypto (HMAC helpers)
│       ├── db/          base, session (sets RLS vars), changelog, rls.sql (policies, applied by migration)
│       ├── authz/       policies.py, deps.py, redaction.py (role-specific DTO shaping)
│       ├── adapters/    storage.py (S3), omnidim.py, sarvam.py, assemblyai.py, gemini.py, webpush.py, email.py
│       │                + simulators/ (omnidim_sim.py, sarvam_sim.py, llm_sim.py)
│       ├── clinical/    engine.py, rag.py, llm_explain.py
│       ├── automation/  events.py, workflows/*.py, planner.py, dispatcher.py, channel_policy.py
│       ├── voice/       calls.py, tools_router.py, webhook_router.py, budget.py, scripts/ (prompt templates)
│       ├── assistant/   router.py, intents.py, guardrails.py
│       ├── jobs/        router.py (internal, HMAC), registry.py
│       └── modules/<domain>/ models.py · schemas.py · service.py · router.py
│   └── tests/  unit · api · authz_matrix · leak · rls · automation · voice · clinical
└── apps/web/src/
    ├── app/ (router, providers, guards, layouts)
    ├── lib/ (api client, auth, i18n, ids, format, push, audio-recorder, triage)
    ├── components/ (ui, common)
    ├── features/ (auth, citizen, asha, doctor, admin, assistant)
    └── locales/ (kn.json, hi.json, en.json)
```

**Layering:** `router` (HTTP + authz dependency) → `service` (rules + transaction) → `models`. Routers never touch the ORM. Services never import FastAPI. The same service functions serve REST, voice tools, automation and (Part B) sync, so there is **one code path per business action**.

---

## 8. Access control — leak-proof by design

### 8.1 The rules you asked for (normative)

| # | Rule |
|---|---|
| R1 | **Citizens can never open ASHA, doctor or admin dashboards or APIs.** This is enforced by a server role check on every `/asha`, `/doctor` and `/admin` router (not just hidden UI), and by frontend guards. |
| R2 | **ASHA** can see and work on patients in her assigned villages or patients she registered: demographics, reports/uploads, vitals, triage, pregnancies, immunizations, referrals and doctor responses, prescriptions, and "advice for ASHA". She **cannot** see doctors' private consultation notes or patients outside her scope. |
| R3 | **ASHA generates a unique Patient Access Code** for any patient in her scope (citizens can also generate one for themselves or dependents). |
| R4 | A **doctor enters the code** → gets **full access to that patient's complete record (including every ASHA-collected record) for 24 hours** from redemption. One code serves one doctor, once. |
| R5 | **Referral:** the ASHA's referral sends the doctor a **referral packet** with the reason, urgency, full history snapshot, the ASHA's findings and attachments. Opening the full live record from the referral performs a one-click code redemption → a 24-hour grant (same rule as R4). |
| R6 | A doctor can see the **ASHA linked to the patient** (name, ASHA ID, phone, villages) and assign that ASHA follow-up tasks for that patient. A doctor cannot browse ASHAs' other patients. |
| R7 | **Admin** manages identities and master data and sees aggregates and audit logs. **No routine access to clinical records.** |
| R8 | **No access means 404, not 403**, so the existence of a record is never revealed. |
| R9 | Every patient-data read by anyone other than the owner is **audit-logged**. The patient and their ASHA can see "who opened the record and when". |

### 8.2 Enforcement layers (all four required)
1. **Router role gate:** `require_role("doctor", verified=True)` etc. Citizens are rejected on every non-citizen router.
2. **Policy layer:** `authz/policies.py`.
   - `can_read_patient(actor, patient_id)`, `can_write_clinical(actor, patient_id)`, `scope_patients_query(actor, q)`.
   - All patient lookups go through `patients.service.get_accessible(actor, id)`.
3. **Postgres Row-Level Security (defense in depth):**
   - The app connects as role `sahayak_app` (not the table owner). Every patient-scoped table has `ENABLE` and `FORCE ROW LEVEL SECURITY`.
   - At the start of each transaction the session layer runs `select set_config('app.user_id', :uid, true), set_config('app.role', :role, true), set_config('app.voice_call_id', :vc, true)`.
   - Policies call `app.can_read_patient(patient_id)`, a `SECURITY DEFINER` SQL function owned by the migration role with a fixed `search_path`. It implements the same rules as R2–R7:
     - owner/guardian
     - ASHA village or creator
     - an active doctor grant (`now() between starts_at and expires_at and revoked_at is null`)
     - a referral-packet scope (packet table only)
     - `app.role = 'system'` for jobs
     - `app.role = 'voice'` limited to the single patient bound to `app.voice_call_id`
   - **If a developer forgets a filter, the database still returns nothing.**
4. **Response redaction:** `authz/redaction.py` builds role-specific DTOs. For example, the ASHA view of a consultation contains only `advice_for_asha`, `prescription`, `follow_up_date`; a citizen's view of their own record hides internal review notes; voice tools return only the fields in their contract.

### 8.3 Other leak guards
- UUIDv7 IDs (not guessable) plus 404 semantics plus rate limits.
- **No patient data in URLs or query strings** (codes are POSTed in the body), push payloads (push says "You have a new update", the content loads after login), or logs (masked).
- The LLM and Omnidim receive only the minimum fields (§12.4, §13.3).
- File downloads use 60-second presigned URLs, issued only after the authz check, plus `Content-Disposition: attachment`.

### 8.4 Patient Access Code lifecycle

| Step | Behaviour |
|---|---|
| Generate | ASHA (her scope) or citizen (self/dependents) taps *Generate doctor access code*, optionally choosing a specific facility/doctor. The server creates an 8-character code (CSPRNG), stores **only its SHA-256 hash**, and sets `redeem_by = now + 24h`. The UI shows the code big, as a QR, and with a "read aloud" button. It can be printed on the referral slip. |
| Redeem | An **APPROVED** doctor `POST /doctor/access/redeem {code}` → hash lookup, unused, not expired, not revoked, and (if restricted) matching doctor/facility → creates `access_grants(doctor, patient, starts_at=now, expires_at=now+24h, via=CODE)` and marks the code used. |
| Notify | The patient (in-app/push) and the patient's ASHA: *"Dr. X (PHC Garag) opened your records. Access ends tomorrow 10:42."* |
| Use | For 24 h the doctor can read the full record and write consultations, prescriptions and reviews. A countdown banner shows the time left. |
| Expire | At `expires_at` access stops automatically (the query-time check; no job is needed). The doctor keeps **only their own authored consultations** visible to themselves (medico-legal), not the patient's other data. |
| Extend | The doctor taps *Request more time* → the ASHA and patient get a request → either can approve → a new 24-hour grant. |
| Revoke | The ASHA who created the code, or the patient, can revoke the code or an active grant instantly. |
| Abuse limits | 5 wrong codes per doctor per hour → 1 h block plus an admin alert. 20 redemptions per doctor per day max (alert above that). Every attempt is audited. |
| Break-glass | Emergency access by Health ID plus a written reason → 24 h grant, admin review queue, patient and ASHA notified. |

### 8.5 Referral packet (what the doctor sees and why)

When an ASHA creates a referral, the server **freezes a snapshot** (`referral_packets.content` JSON + a generated PDF):
- **Reason for referral:** category (e.g. *Suspected pre-eclampsia*, *High fever > 3 days*, *Danger sign in newborn*, *Lab abnormality*, *Other*) plus the ASHA's own words (text or a voice-note transcript).
- Urgency (EMERGENCY / URGENT / ROUTINE) and the rules-engine result: risk, red flags fired, likely conditions with the matched symptoms and vitals.
- Patient summary: age, sex, village, allergies, chronic conditions, current medicines, pregnancy (gestation, EDD, ANC history, high-risk factors), child immunization status.
- Vitals: today's readings plus the trend of the last 5 readings per vital.
- History: previous referrals and outcomes, previous consultations' diagnoses and advice, recent triage assessments.
- Attachments: report files (links resolved under authz).
- ASHA contact (name, ASHA ID, phone) and the patient's preferred language.

Receiving-facility approved doctors (or the named doctor) can read the **packet** while the referral is open and for 30 days after it closes. The **full live record** requires the 24-hour grant (R5).

---

## 9. Data model (PostgreSQL on Neon)

Conventions:
- `id uuid` (UUIDv7), `created_at`, `updated_at`.
- **Syncable** tables also carry `version int`, `deleted_at`, `created_by`, `client_created_at` (used in Part B, present from day one).
- Text enums use `CHECK` constraints. UTC storage, IST display.

### 9.1 Identity and preferences
- **users:** `role`, `status` (INVITED|ACTIVE|LOCKED|DEACTIVATED), `username citext unique`, `public_code unique`, `email citext unique`, `email_verified`, `phone`, `password_hash`, `google_sub unique`, `full_name`, `must_change_password`, `totp_secret_enc`, `failed_login_count`, `locked_until`, `token_version`, `last_login_at`
- **user_preferences:** `user_id pk`, `preferred_language`, `has_smartphone`, `allow_ai_calls`, `allow_ai_calls_at`, `call_window_start`, `call_window_end`, `voice_gender_pref`, `notify_push`, `notify_email`
- **doctor_profiles:** registration number + council (unique pair), qualification, specialization, years of experience, `languages[]`, `practice_type`, `facility_id`, `verification_status` (PENDING|APPROVED|REJECTED|SUSPENDED), `verified_by`, `verified_at`, `decision_reason`, `document_file_ids[]`
- **asha_profiles:** `phc_facility_id`, `supervisor_name`
- **asha_villages:** (`asha_user_id`, `village_id`)
- **sessions**, **devices**, **push_subscriptions** (`user_id`, `endpoint`, `p256dh`, `auth`, `created_at`, `revoked_at`)

### 9.2 Master data
- **facilities:** code, name, type (SC|PHC|CHC|DH|MC|PRIVATE_CLINIC|PRIVATE_HOSPITAL), ownership, district, block, address, lat, lng, phone
- **villages:** code (LGD if known), name, block, district, state, lat, lng

### 9.3 Clinical (syncable)
- **households:** village, house number, head name, phone, `asha_user_id`
- **patients:** `health_id`, `owner_user_id`, `guardian_patient_id`, `household_id`, `full_name`, `dob` / `age_years`, `sex`, `phone`, `abha_number`, `blood_group`, `village_id`, `allergies[]`, `chronic_conditions[]`, `current_medications jsonb`, `emergency_contact`, `registered_by`
- **patient_preferences:** same fields as `user_preferences`, used when the patient has no account
- **encounters:** patient, type (ASHA_HOME_VISIT|SELF_REPORT|OPD|TELECONSULT|ANC|IMMUNIZATION), `performed_by`, facility, `occurred_at`, notes
- **observations:** patient, encounter, `code` (`bp_systolic`, `bp_diastolic`, `heart_rate`, `temperature_c`, `spo2`, `resp_rate`, `weight_kg`, `height_cm`, `muac_cm`, `blood_glucose_random`, `blood_glucose_fasting`, `hemoglobin`, `fetal_heart_rate`, `fundal_height_cm`, `urine_albumin`, `urine_sugar`, `platelets`, `wbc`, `creatinine`), value, unit, `observed_at`, `source` (MANUAL|OCR|DEVICE), `recorded_by`
- **triage_assessments:** inputs snapshot, `rules_version`, risk, `red_flags`, `conditions`, advice, refer, `llm_explanation`, `llm_model`, `review_status` (NOT_REQUIRED|PENDING|AGREED|MODIFIED|ESCALATED), reviewer fields
- **referrals:** patient, triage, `from_user_id`, `to_facility_id`, `to_doctor_id`, urgency, `reason_category`, `reason_text`, status (CREATED|ACKNOWLEDGED|BOOKED|SEEN|CLOSED|CANCELLED), `appointment_id`, `doctor_response`, `access_code_id`, timestamps
- **referral_packets:** `referral_id unique`, `content jsonb`, `pdf_file_id`, `created_at` (immutable)
- **consultations:** SOAP fields, `diagnosis_text`, `advice_for_asha`, `follow_up_date`, `signed_at`
- **prescriptions:** `items jsonb`, `pdf_file_id`
- **pregnancies**, **anc_visits**, **immunization_doses:** as in v1 (EDD = LMP + 280 days; UIP schedule from `rules.json`)
- **tasks:** assignee, patient, type (ANC_DUE|VACCINE_DUE|FOLLOW_UP|REFERRAL_CHECK|HIGH_RISK_VISIT|REMIND_PATIENT|CUSTOM), `title_key` + params, due date, priority, status, source (AUTO|DOCTOR|MANUAL|AUTOMATION), `source_ref` (unique for AUTO)
- **surveillance_reports**, **alerts**, **files** (with `extraction_status`, `extracted`, `confirmed_at`)

### 9.4 Access
- **access_codes:** `patient_id`, `code_hash unique`, `created_by`, `restricted_doctor_id`, `restricted_facility_id`, `redeem_by`, `redeemed_at`, `redeemed_by`, `revoked_at`, `purpose` (GENERAL|REFERRAL)
- **access_grants:** `patient_id`, `doctor_user_id`, `via` (CODE|REFERRAL_CODE|APPOINTMENT|BREAK_GLASS|EXTENSION), `source_id`, `starts_at`, `expires_at`, `revoked_at`, `reason`. Index on (`doctor_user_id`, `patient_id`, `expires_at`).
- **access_extension_requests:** grant, doctor, status, `decided_by`
- **audit_log** (append-only): actor, role, action, entity, `patient_id`, ip, ua, `request_id`, metadata

### 9.5 Appointments
- **doctor_availability** (weekly template), **availability_exceptions**
- **appointments:** patient, doctor, facility, `slot_start`, `slot_end`, mode, status (BOOKED|CONFIRMED|CHECKED_IN|COMPLETED|CANCELLED|NO_SHOW), reason, `booked_by_kind` (CITIZEN|ASHA|DOCTOR|AUTOMATION|VOICE_AGENT), `referral_id`, `confirmation_status` (PENDING|CONFIRMED_BY_PATIENT|NO_RESPONSE)
- **Partial unique index** (`doctor_user_id`, `slot_start`) WHERE status NOT IN ('CANCELLED'). This makes double booking impossible.

### 9.6 Automation and notifications
- **domain_events:** `id`, `type`, `aggregate`, `aggregate_id`, `payload jsonb`, `occurred_at`, `processed_at`. Written in the same transaction as the business change (transactional outbox).
- **message_jobs:** one planned communication.
  - Fields: `kind` (e.g. APPT_REMINDER_24H), `recipient_patient_id` / `recipient_user_id`, `context jsonb`, `priority` 1–4, `not_before`, `expires_at`, `status` (PLANNED|IN_PROGRESS|DELIVERED|ACKED|FAILED|CANCELLED|EXPIRED), `dedupe_key unique`, `attempts`, `next_attempt_at`, `channel_plan jsonb`.
- **message_deliveries:** `job_id`, `channel` (IN_APP|PUSH|EMAIL|VOICE|ASHA_TASK), status, `provider_ref`, error, `sent_at`, `acked_at`
- **notifications:** in-app inbox rows
- **job_runs:** cron idempotency, unique (`job_name`, `window_start`)

### 9.7 Voice
- **voice_calls:**
  - Links: `message_job_id`, `patient_id`, `call_type`.
  - Call details: `to_number_masked`, `to_number_enc`, `language`.
  - Lifecycle: `status` (QUEUED|DISPATCHED|IN_PROGRESS|COMPLETED|NO_ANSWER|BUSY|FAILED|VOICEMAIL|CANCELED|SIMULATED), `omnidim_request_id`, `omnidim_call_id`, `call_token_hash`, `token_expires_at`, `allowed_tools[]`, `dispatched_at`, `ended_at`.
  - Results: `duration_sec`, `billed_minutes`, `outcome`, `summary`, `extracted jsonb`, `needs_review bool`.
- **voice_tool_invocations:** `call_id`, `tool`, `args_hash`, `request jsonb` (redacted), `result jsonb`, `status`, `created_at`. Unique (`call_id`, `tool`, `args_hash`).
- **voice_budget:** singleton with `total_minutes_cap`, `daily_minutes_cap`, `minutes_used_total`, `minutes_used_today`, `minutes_reserved`, `day`, `kill_switch`
- **voice_webhook_events:** `omnidim_call_id`, `received_at`, `payload_redacted jsonb`, `processed_at`, `error`. Unique on `omnidim_call_id`.

### 9.8 Assistant
- **assistant_sessions:** `user_id`, `patient_id`, language, `started_at`
- **assistant_turns:** session, `role` (user|assistant), text, intent, `tool_used`, `audio_file_id` (TTS cache ref), `created_at`. Kept 30 days, then purged.
- **tts_cache:** `sha256(text|lang|voice)` → `file_id`

### 9.9 Sync (Part B, created in Part A)
- **change_log** (seq, entity, id, op, `village_id`, `patient_id`, `user_id`), **sync_ops**, **sync_conflicts**. Part A writes to `change_log` from the start, so Part B needs no backfill.

---

## 10. Clinical intelligence (unchanged principles from v1, condensed)

- **`rules.json`** (versioned) holds:
  - symptoms with kn/hi/en labels and synonyms
  - vital ranges
  - red flags (DSL: `all` / `any` / `not` over symptom, vital and patient leaves)
  - 12 conditions with weights, thresholds, escalations, ASHA actions, ASHA-kit medicines, self-care, differentials
  - ANC schedule, pregnancy high-risk rules, UIP immunization schedule
  - referral reason categories
- **The same engine runs in Python (server) and TypeScript (browser).** At least 60 golden vectors run in both CI suites; any mismatch fails the build.
- **Risk** = max(red flags, critical vitals → EMERGENCY, abnormal vitals → MEDIUM, condition base risk, escalations). HIGH/EMERGENCY assessments go to the doctor review queue of the patient's PHC.
- **The LLM explains and never decides.**
  - It gets top guideline chunks (Postgres FTS) plus the rules output plus age/sex/pregnancy/symptoms/vitals only (no name, phone or Health ID).
  - It must return strict JSON `{explanation, questions_to_ask[], counselling_points[]}` in the user's language, validated by Pydantic, with a 8-second timeout. Otherwise the result is rules-only.
- **Citizens never see prescription drug names.** ASHA medicine suggestions are limited to the ASHA kit.
- **OCR:** upload → Gemini extraction with a JSON schema → range checks → the user confirms each value → saved as observations with `source=OCR`.
- The rules content must be reviewed by a qualified doctor before any real-world use. EMERGENCY always shows "Call 108" plus the nearest facility.

---

## 11. AI automation engine (so ASHAs and doctors don't carry the coordination load)

### 11.1 Model
```
business action (service) ──writes──▶ domain_events (same transaction)
cron "process_events" ──▶ workflows react ──▶ create/cancel message_jobs, tasks, appointments
cron "dispatch_messages" ──▶ channel_policy picks channel ──▶ deliver ──▶ message_deliveries
acks (push click / in-app read / voice outcome / appointment confirm) ──▶ job ACKED, stop escalating
```
- Each workflow is a pure function `(event, db_state) -> list[Action]`, so it is unit-testable.
- Actions are applied in one transaction. `dedupe_key` makes every planned message idempotent (e.g. `APPT_REMINDER_24H:{appointment_id}`).
- When the underlying thing changes (an appointment is cancelled or rescheduled), the related jobs are **cancelled or re-planned** in the same transaction, so no stale reminders go out.

### 11.2 Channel policy (per message job)
1. **IN_APP:** always written (it's the record of truth).
2. **PUSH:** if the recipient has an active push subscription and it is within 07:00–21:00 IST.
3. **EMAIL:** if verified and opted in (optional adapter).
4. **VOICE (Omnidim):** only if **all** of these hold:
   - the job's `priority ≤ VOICE_MIN_PRIORITY` (default 2)
   - the patient `allow_ai_calls = true` with a valid phone
   - (`has_smartphone = false`, **or** push/in-app is not acked by `voice_after`)
   - within the patient's call window and 09:00–19:00 IST
   - `VOICE_ENABLED` and the budget is available and the kill switch is off
   - in live mode, the number is in `VOICE_ALLOWED_NUMBERS` (if that list is set)
   - no other call is in progress (concurrency 1)
5. **ASHA_TASK (fallback):** if still not acked by `asha_after` and the patient has an assigned ASHA. Batched into her Today list as one line (*"Remind Lakshmi: PHC appointment tomorrow 10:30"*), **never** a separate interruption.

### 11.3 Automated workflows (Part A)

| Trigger | Automation | Channels / timing |
|---|---|---|
| Referral **EMERGENCY** created | No booking. Immediate alert to the receiving facility's on-duty/approved doctors (push + in-app, priority 1). The ASHA's screen shows the 108 / transport guidance card. A packet is generated. | Immediate |
| Referral **URGENT** created | **Auto-book** the earliest free slot within 24 h at the receiving facility (named doctor first, then any approved doctor there with availability) → appointment `booked_by_kind=AUTOMATION` → notify the doctor (packet + slot) and the patient (confirmation) → create an ASHA task "Ensure patient reaches PHC". If no slot exists → alert the facility doctors "Unscheduled urgent referral" plus an admin alert. | Patient confirmation: in-app/push now; **voice call within 1 h if no smartphone or not acked** |
| Referral **ROUTINE** created | Auto-book the earliest slot within 7 days, the same way | Push/in-app; voice T-24h if needed |
| Referral not acknowledged by a doctor | URGENT after 4 h, ROUTINE after 48 h → escalate to all approved doctors at the facility + an admin alert | — |
| Appointment booked (any source) | Plan `APPT_CONFIRM` (now), `APPT_REMINDER_24H`, `APPT_REMINDER_2H` | 24h: push; **voice** for no-smartphone patients or unacked (priority 2); 2h: push only |
| Voice/patient **reschedules or cancels** | The tool call updates the appointment atomically → re-plans or cancels reminders → notifies the doctor (in-app) → if a referral is linked, an ASHA task is created | — |
| Appointment passes without check-in | 2 h after the slot ends, if the doctor didn't mark it → status `NO_SHOW` (auto) → `MISSED_APPT_FOLLOWUP` job: offer reschedule (push; voice if priority) + ASHA task | — |
| Consultation with `follow_up_date` | Patient reminder T-1 day + ASHA task on the date + (optional) auto-book a follow-up slot if the doctor ticked "book follow-up" | — |
| ASHA task due tomorrow for a patient (ANC, vaccine, high-risk visit) | `ASHA_VISIT_NOTICE` to the patient at 18:00 the day before: *"Your ASHA Sunita will visit tomorrow for your pregnancy check-up. Please be at home."* | Push/in-app; voice only for high-risk pregnancy or overdue items |
| ANC due in 3 days / overdue by 7 days | Patient reminder; ASHA task (overdue gets priority 2 and voice-eligible) | — |
| Vaccine due in 3 days / overdue by 7 days | Guardian reminder; ASHA task (overdue gets priority 2) | — |
| 48 h after a URGENT/EMERGENCY referral with no consultation recorded | `POST_REFERRAL_CHECK` voice call (priority 1): *"Did you reach the hospital? Any danger signs?"* → a danger sign triggers the 108 advice + an ASHA and doctor alert | Voice (budget permitting), else ASHA task |
| Daily 07:00 | ASHA "Today plan" push. Doctor digest (today's appointments, pending reviews, new referrals). | Push/in-app |
| Outbreak alert | Admin + village ASHAs + PHC doctors | Push/in-app |

### 11.4 Reliability rules
- **Idempotent:** `dedupe_key` uniqueness plus `voice_tool_invocations` uniqueness plus webhook uniqueness.
- **Exactly-once effect:**
  - Message dispatch claims jobs with `SELECT … FOR UPDATE SKIP LOCKED`.
  - Status moves `PLANNED → IN_PROGRESS` before any external call.
  - A crash leaves `IN_PROGRESS` with a lease (`lease_until`). An expired lease is retried, and dedupe at the provider level (our own `voice_calls` row) prevents double dialling.
- **Bounded retries:** push 3×; voice no-answer/busy → one retry after 2 h inside the window, then fallback; provider 5xx → exponential backoff capped at 3 attempts.
- **Everything is visible:** the Admin Automation Monitor (§17) lists the queue, failures and the reason for each.
- **Kill switches:** `AUTOMATION_ENABLED`, `VOICE_ENABLED`, `ASSISTANT_ENABLED`, and per-kind toggles in admin.

### 11.5 Cron schedule (Cloudflare Cron Triggers, UTC expressions for IST times)

| Job | IST | Notes |
|---|---|---|
| `process_events` + `dispatch_messages` | Every 30 min, 07:00–21:00 | One call runs both |
| `daily_plan` (generate tasks, mark missed, plan ANC/vaccine/visit notices, auto no-show) | 05:00 | — |
| `morning_digest` | 07:00 | — |
| `escalations` + `outbreak_detection` | Hourly, 07:00–21:00 | — |
| `purge` (assistant turns > 30 days, webhook payloads > 30 days, expired codes) | 03:00 | — |

The Worker signs each call with `X-Job-Signature: HMAC(JOBS_SECRET, job|timestamp)`. The API rejects calls with a timestamp more than 5 min old.

---

## 12. Voice calls with OmniDimension (budget-safe, leak-proof)

### 12.1 Setup
- **One** Omnidim agent, *"Sahayak Care Caller"*. Its system prompt branches on `call_context.call_type`, so there is one agent to maintain.
- The languages list includes Kannada, Hindi and English. **Each call sets `__languages`** from the patient's `preferred_language` (e.g. `["Kannada","English"]`), so the call opens in the patient's language.
- **Custom API tools** are configured on the agent, all pointing to `https://<app>/api/v1/voice/tools/<tool>` with the static header `X-Sahayak-Voice-Key: <VOICE_TOOL_KEY>`.
- **Post-call webhook** is set per call through `__post_call_actions.webhook`:
  - `url`: `https://<app>/api/v1/voice/webhook/<VOICE_WEBHOOK_PATH_SECRET>`
  - `extracted_variables`: §12.5
  - `trigger_call_statuses`: `completed`, `voicemail_detected`, `failed`, `no-answer`, `busy`, `canceled`
- The `from_number_id` is left unset (platform default) until a number is bought. **Test with your own phone first:** caller ID and pickup behaviour in India must be verified on a real call. Indian numbers need eKYC.

### 12.2 Call types and scripts (target ≤ 60 s, hard ceiling `VOICE_MAX_CALL_MINUTES`)

| `call_type` | Purpose | Tools allowed |
|---|---|---|
| `APPT_CONFIRM` / `APPT_REMINDER` | Confirm, reschedule or cancel an appointment | `confirm_appointment`, `reschedule_appointment`, `cancel_appointment`, `request_asha_callback` |
| `APPT_BOOKING` | Patient-requested booking (from the app button "Book by phone call", or after a referral when there's no smartphone): offer up to 3 slots from context | `book_slot`, `request_asha_callback` |
| `ASHA_VISIT_NOTICE` | Tell the patient about tomorrow's ASHA visit and ask if they'll be home | `confirm_visit`, `request_reschedule_visit` |
| `MISSED_APPT_FOLLOWUP` | Offer a new slot | `book_slot`, `request_asha_callback` |
| `POST_REFERRAL_CHECK` | Did you reach the hospital? Ask about danger signs | `report_reached`, `report_danger_sign`, `request_asha_callback` |

**Script skeleton (all types), as instructions inside the agent prompt:**
1. Greet in `{language}` as "Sahayak health service on behalf of {facility_name}/{asha_name}".
2. **Identity check:** *"Am I speaking with {patient_first_name} or a family member?"* If it's the wrong person or they refuse: say nothing more about health, set outcome `WRONG_PERSON`, end the call.
3. The purpose in one sentence (details only after the identity check).
4. The question with simple choices. Call the tool. Read back the tool's `message`.
5. If the patient mentions bleeding, fits, breathing difficulty, unconsciousness, severe pain or high fever: call `report_danger_sign`, tell them *"Please call 108 now or go to the nearest hospital"*, then end.
6. Never diagnose, never advise medicines, never read out test results. Keep the call under 60 s. End politely.

### 12.3 `call_context` contract (the minimum PHI sent)
```json
{ "call_type": "APPT_REMINDER", "call_token": "<32-byte random, base64url>",
  "language": "Kannada", "patient_first_name": "Lakshmi",
  "facility_name": "PHC Garag", "doctor_name": "Dr. Patil",
  "appointment": { "date_text": "ನಾಳೆ, ಡಿಸೆಂಬರ್ 4", "time_text": "ಬೆಳಿಗ್ಗೆ 10:30" },
  "slot_options": [ {"slot_ref": "s1", "label": "ಡಿಸೆಂಬರ್ 5 ಬೆಳಿಗ್ಗೆ 11"}, … ],
  "asha_name": "Sunita", "purpose_text": "pregnancy check-up" }
```
- Labels are pre-rendered in the patient's language, so the agent doesn't do date math.
- `slot_ref`s are opaque per-call references mapped server-side. Real slot or patient IDs are never sent.
- `metadata` (not visible to the agent) carries `{ "call_id": "<our voice_calls.id>", "sig": HMAC(VOICE_META_KEY, call_id) }`.

### 12.4 Tool endpoint security (no data can leak through the AI)
- `POST /api/v1/voice/tools/{tool}` checks the following, then runs:
  1. A constant-time compare of `X-Sahayak-Voice-Key`.
  2. The body contains `call_token` → the hash matches a `voice_calls` row with status `DISPATCHED`/`IN_PROGRESS`, unexpired (`dispatched_at + 20 min`), and `tool ∈ allowed_tools`.
  3. The server resolves the patient, appointment and slots **from the call row**. The tool **never accepts patient IDs, phone numbers or free-form record queries**, so prompt injection can't reach other data.
  4. RLS context `app.role='voice'`, `app.voice_call_id=<id>`.
  5. Idempotency on (`call_id`, `tool`, `args_hash`).
  6. The business action goes through the same service as the UI (e.g. `appointments.service.reschedule` with the `SLOT_TAKEN` race handling).
- **Response:** `{ "ok": true, "message": "<one short sentence in the call language>" }`. On a race, `ok:false` plus the next alternative slot label. On any error, a safe message: *"I couldn't do that, your ASHA will call you."* plus an automatic `request_asha_callback`.

### 12.5 Post-call webhook → reconciliation
- **Extracted variables requested:**
  - `outcome`: one of CONFIRMED, RESCHEDULED, CANCELLED, BOOKED, VISIT_CONFIRMED, REACHED_HOSPITAL, NOT_REACHED, DANGER_SIGN, CALLBACK_REQUESTED, WRONG_PERSON, NO_DECISION
  - `danger_sign_text`
  - `callback_time_text`
  - `language_used`
- **Processing:**
  1. Verify the path secret.
  2. Verify `metadata.sig`.
  3. Dedupe by Omnidim `call_id` (`voice_webhook_events` unique).
  4. Store a redacted payload: summary and extracted variables. **The full transcript is discarded** (data minimisation; configurable `VOICE_KEEP_TRANSCRIPT=false`).
  5. Update `voice_calls` (status, duration, `billed_minutes = ceil(duration/60)`).
  6. Release the budget reservation and charge the actual minutes.
  7. **Tool calls are the source of truth** for bookings. If the extracted `outcome` contradicts the tool log (e.g. outcome RESCHEDULED but no successful reschedule tool call), set `needs_review=true` → admin queue + an ASHA task to verify by phone.
  8. Mark the `message_job` ACKED, or schedule the retry/fallback per §11.4.
- If no webhook arrives within 30 min of dispatch, a sweeper job marks the call `FAILED_NO_WEBHOOK` and falls back (it can also query `GET /api/v1/calls/logs/{id}` from Omnidim to reconcile).

### 12.6 Simulate mode (default for dev, CI and seed data)
- `VOICE_MODE=simulate`: `adapters/simulators/omnidim_sim.py` runs the **whole real pipeline**. It creates the call row, emits tool calls against our real tool endpoints from a scenario script (CONFIRM, RESCHEDULE with a race, NO_ANSWER, DANGER_SIGN, WRONG_PERSON, NO_WEBHOOK), then posts a signed fake webhook. **Zero rupees spent**, and every branch is tested.
- `VOICE_MODE=live` requires `VOICE_ALLOWED_NUMBERS` to be non-empty in non-production environments. Admin "Test call" dials only allow-listed numbers.

### 12.7 Budget guard (built for your ~₹10 balance)
- `voice_budget.total_minutes_cap` = what you can afford (set it to `1.5` for ₹10). `daily_minutes_cap` defaults to the same.
- Before dispatch: `reserve = VOICE_MAX_CALL_MINUTES` (default 1.5). If `used + reserved + reserve > cap` → **don't dial** → fall back to the next channel + raise a `VOICE_BUDGET_EXHAUSTED` admin alert.
- After the webhook, reserve is released and actual billed minutes are charged.
- **Priority order when the budget is scarce:** POST_REFERRAL_CHECK (EMERGENCY/URGENT) > APPT_CONFIRM for urgent referrals > MISSED_APPT_FOLLOWUP > other reminders. Lower priorities never use voice once remaining minutes fall below `VOICE_RESERVE_FOR_PRIORITY1` (default 3 min).
- An admin Voice Centre shows: remaining minutes, the estimated ₹ (using the configured rate), the calls list, outcomes, failures, the kill switch, and a test call.
- **Demo plan:** run everything in simulate mode, then make **one** live call to your own phone during the pitch (an APPT_REMINDER in Kannada with a reschedule). That is ~1 minute.

---

## 13. In-app multilingual AI assistant ("Sahayak Sathi")

### 13.1 What it does
Citizens (and ASHAs) **talk in their own language** (from their profile) by holding a mic button, or type. The assistant:
- answers "When is my next appointment?", "When will my ASHA come?", "What did the doctor say?", "Which vaccine is due for my baby?"
- **books, reschedules or cancels appointments** (with a confirm step)
- explains a confirmed report in simple words
- runs a **symptom check** through the rules engine with follow-up questions
- gives general health-education answers grounded in the guideline corpus

It replies in text **and** audio in the same language. It is cheaper than phone minutes: STT ≈ ₹0.5/min, TTS ≈ ₹30 per 10k characters.

### 13.2 Pipeline
```
record (webm/opus ≤ 30 s, client-side VAD trims silence) → POST /assistant/turn (multipart, Turnstile token on session start)
 → Sarvam STT (language hint = preferred_language; auto-detect fallback) → transcript
 → guardrails.pre (emergency keywords in kn/hi/en → immediate 108 card + ASHA alert; PII/abuse filter)
 → intent router: deterministic intents first (regex/keyword + small LLM classification) → tool functions (same services, same authz as UI)
 → else LLM answer (Sarvam-105B; fallback Gemini) with system prompt: safe health educator, user's language, ≤ 3 short sentences,
   never diagnose/prescribe, cite "talk to your ASHA/doctor", RAG chunks attached
 → guardrails.post (block drug names for citizens, block diagnosis phrasing, length cap)
 → TTS (Bulbul v3, voice by language/gender pref) via tts_cache → audio URL
 → response {transcript, reply_text, reply_audio_url, actions[], requires_confirmation?}
```
- Any **write action** (book, cancel) returns `requires_confirmation` with a summary. It is executed only after the user taps **Confirm** (or says "yes", which gets a second STT turn).
- **Scope:** a citizen's assistant can only touch their own and their dependents' records. An ASHA's assistant uses ASHA scope. The tools reuse the service layer, so RLS and the policies apply automatically.
- **Limits:** 30 turns per user per day. Monthly ₹ caps per provider. When a cap is hit → text-only mode, then rules-only symptom check.

### 13.3 Data minimisation
- STT audio is not stored after transcription.
- Transcripts are kept 30 days for safety review, then purged.
- The LLM receives no name, phone or Health ID.

### 13.4 TTS pre-generation (saves money; enables offline in Part B)
`sahayak tts-pregenerate` renders every advice and red-flag string in `rules.json` × 3 languages (plus fixed assistant phrases) once via Bulbul. It stores the results in object storage with `tts-manifest.json` (text hash → file). The web app plays these instantly; Part B precaches them for offline read-aloud. Only changed strings are re-rendered.

---

## 14. Role features (complete list)

### 14.1 ASHA
- **Today:** auto plan (ANC, vaccines, follow-ups, high-risk, "remind patient" items from automation), alerts, quick search.
- **Households and patients:** register (with language and call preferences), Health ID card print, QR scan.
- **Visit wizard:** vitals → symptom chips (or voice) → triage → advice (read aloud) → actions: **Refer** (reason category + notes/voice note → auto-packet + auto-booking per urgency), counselling done, ASHA-kit medicine given, schedule follow-up.
- **Patient hub:** timeline, reports/uploads (view + upload photo → OCR → confirm), vitals trends, pregnancy, immunizations, referrals + doctor responses, prescriptions, "who accessed".
- **Generate doctor access code** (§8.4) with QR, read-aloud and revoke.
- **Maternal tracker**, **immunization tracker**, **referral tracker** (status timeline: Created → Booked → Acknowledged → Seen → Closed, with the doctor's advice).
- **Surveillance report**, village map, monthly report (auto-filled), estimated incentives (SHOULD).
- **Assistant** in her language. Settings.

### 14.2 Doctor (APPROVED)
- **Dashboard:** today's appointments (with AI confirmation status ✓/✗/pending), new referrals by urgency, review queue count, active grants with time left.
- **Referral inbox:** packet viewer (reason, full history, vitals trends, ASHA findings, attachments, ASHA contact) → Acknowledge / **Open full record (24 h)** / Respond with advice for the ASHA / Close.
- **Access patient by code:** 8-box code input or QR scan; countdown banner; request extension.
- **Patient 360°** (within grant): summary, timeline, **ASHA-collected records** (visits, vitals, triage, notes, uploads), maternal, immunization, files, consultations.
- **Review queue:** AI assessment → Agree / Modify / Escalate + advice + follow-up (auto ASHA task + patient reminders).
- **Consultation + e-prescription** (PDF with registration number), "book follow-up" tick-box.
- **Availability** template + exceptions. **Appointments** day view (check-in/complete/no-show).
- **My patients' ASHAs:** contact cards; assign a task to the ASHA for a patient under an active grant or referral.

### 14.3 Citizen
- **Home:** next appointment (with AI-call status), next ASHA visit, reminders, Health Card preview, big **Talk to Sahayak** mic button.
- **Health Card** (QR), records timeline, vitals charts, upload report (OCR + confirm), self symptom-check.
- **Book a doctor:** filters (specialization, govt/private, language, distance) → slot → confirm; or "**Book by phone call**", which dispatches an APPT_BOOKING call if voice is enabled.
- **Sharing:** generate a code; active grants with revoke; access log.
- **Family / dependents.** **Settings:** language, smartphone/call preferences and consent, notifications (enable push), export my data, delete-request.
- **Cannot** access any `/asha`, `/doctor` or `/admin` routes (R1).

### 14.4 Admin
- **Overview KPIs.** **Doctor verification queue.** **ASHA management** (create/import, slips, reset, villages, deactivate, revoke sessions). Facilities and villages (CRUD + CSV).
- **Users directory.** **Audit and break-glass review.** **Alerts and outbreak map.** Analytics (disease, maternal, immunization coverage).
- **Automation Monitor:** queues by kind and status, failures with reasons, retry/cancel, per-kind toggles.
- **Voice Centre** (§12.7). **AI usage and costs** (STT/TTS/LLM/OCR per month vs caps).
- **System:** job last-runs, adapter health, DB status.

---

## 15. API specification

### 15.1 Conventions
- `/api/v1`, JSON, snake_case. Cursor pagination `{items, next_cursor}`.
- An `Idempotency-Key` header is accepted on creates. `X-Request-ID` on every response.
- ISO-8601 UTC timestamps.
- OpenAPI docs are disabled in production unless `DOCS_ENABLED=true`.

### 15.2 Error envelope and codes
`{ "error": { "code", "message", "details", "request_id" } }`

**Codes:** VALIDATION_ERROR, AUTH_INVALID_CREDENTIALS, AUTH_TOKEN_EXPIRED, AUTH_PASSWORD_CHANGE_REQUIRED, AUTH_TOTP_REQUIRED, AUTH_ACCOUNT_LOCKED, AUTH_ACCOUNT_DEACTIVATED, FORBIDDEN, NOT_FOUND, CONFLICT, USERNAME_TAKEN, SLOT_TAKEN, DOCTOR_NOT_VERIFIED, ACCESS_CODE_INVALID, ACCESS_CODE_RATE_LIMITED, GRANT_EXPIRED, RATE_LIMITED, FILE_TOO_LARGE, UNSUPPORTED_FILE_TYPE, BUDGET_EXHAUSTED, PROVIDER_UNAVAILABLE, CONFIRMATION_REQUIRED, INTERNAL_ERROR.

The UI maps every code to i18n text.

### 15.3 Route catalog
Legend: P = public, C = citizen, A = asha, D = approved doctor, D* = doctor with an active grant, AD = admin, S = system (HMAC), V = voice tool (key + call_token).

**System:** `GET /health` (P, no DB) · `GET /ready` (P, DB ping, used only by deploy checks) · `GET /meta` (P) · `GET /verify/doctor/{code}` (P)

**Auth:**
- `POST /auth/login`, `POST /auth/google`, `POST /auth/register` (P + Turnstile)
- `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/change-password`, `POST /auth/totp/setup|verify` (AD)
- `GET /auth/me`, `GET /users/username-available`
- `POST /onboarding/citizen`, `GET|PATCH /me/preferences`, `POST /push/subscribe`, `DELETE /push/subscribe`

**Doctor onboarding:** `GET|POST /doctor/application` (doctor any status)

**Patients and clinical:**
- `GET /me/patients` (C), `POST /me/dependents` (C), `POST /patients` (A)
- `GET /asha/patients` (A), `GET|PATCH /patients/{id}` (C owner, A scope, D*)
- `GET /patients/{id}/summary|timeline|observations|card` (C, A, D*), `POST /patients/{id}/observations` (C self, A, D*)
- `GET|POST /households`, `PATCH /households/{id}` (A)
- `POST /encounters` (A, D*). The visit is saved atomically and the server re-runs the rules.
- `POST /triage/assess` (C self-check, A, D*), `GET /triage/{id}`
- `POST /pregnancies`, `PATCH /pregnancies/{id}`, `POST /pregnancies/{id}/anc-visits/{n}/complete` (A, D*)
- `GET /patients/{id}/immunizations`, `POST /immunizations/{dose_id}/administer|mark` (A, D*)
- `GET /tasks`, `PATCH /tasks/{id}` (A own), `POST /tasks` (A; D for a patient's ASHA under grant/referral)
- `POST /surveillance/reports`, `GET /surveillance/summary` (A, D, AD)
- `GET /asha/today`, `GET /asha/monthly-report`, `GET /asha/monthly-report.pdf`, `GET /asha/incentives` (A)

**Access (R3–R9):**
- `POST /access-codes` `{patient_id, restricted_doctor_id?, restricted_facility_id?}` (A scope, C self/dependents) → `{code, redeem_by, qr_payload}` (the code is returned once)
- `GET /patients/{id}/access-codes` (A, C), `POST /access-codes/{id}/revoke` (creator, C owner)
- `POST /doctor/access/redeem` `{code}` (D) → `{patient_id, expires_at}`
- `GET /doctor/grants` (D), `POST /doctor/grants/{id}/extension-request` (D), `POST /access-extensions/{id}/approve|reject` (A, C)
- `POST /patients/{id}/grants/{grant_id}/revoke` (A, C)
- `POST /doctor/access/break-glass` `{health_id, reason}` (D)
- `GET /patients/{id}/access-log` (C, A)

**Referrals:**
- `POST /referrals` `{patient_id, triage_id?, to_facility_id, to_doctor_id?, urgency, reason_category, reason_text?, voice_note_file_id?, consent_confirmed:true}` (A, D) → creates the packet + access code + automation
- `GET /asha/referrals` (A), `GET /doctor/referrals?status&urgency` (D)
- `GET /referrals/{id}/packet` (receiving D, creating A), `GET /referrals/{id}/packet.pdf`
- `POST /referrals/{id}/acknowledge|open-record|respond|close` (D)
- `POST /referrals/{id}/cancel` (creating A)

**Doctor:**
- `GET /doctor/dashboard`, `GET /doctor/review-queue`, `POST /triage/{id}/review` (D)
- `GET /doctor/patients` (D, active grants)
- `POST /consultations` (D*), `GET /consultations/{id}`, `GET /consultations/{id}/prescription.pdf`
- `GET|PUT /doctor/availability`, `GET /doctor/appointments`, `PATCH /appointments/{id}` (D)
- `GET /doctor/ashas` (D: ASHAs linked via grants/referrals/facility)

**Appointments:**
- `GET /doctors` (C, A: verified only), `GET /doctors/{id}/slots?date`
- `POST /appointments` (C, A), `GET /me/appointments` (C), `POST /appointments/{id}/cancel|reschedule` (C, A booker, D)
- `POST /appointments/request-call` (C: dispatches an APPT_BOOKING voice call if eligible)

**Assistant:** `POST /assistant/sessions` (C, A + Turnstile) · `POST /assistant/turn` (multipart audio or text) · `POST /assistant/confirm/{action_id}` · `GET /assistant/sessions/{id}`

**Voice:**
- `POST /voice/tools/{tool}` (V)
- `POST /voice/webhook/{path_secret}` (Omnidim; verified by path secret + metadata signature)
- `GET /admin/voice/summary|calls`, `POST /admin/voice/test-call`, `PATCH /admin/voice/budget` (AD)

**Files:** `POST /files` · `GET /files/{id}` (→ 302 to a 60-second presigned URL after authz) · `POST /files/{id}/extract` · `POST /files/{id}/confirm`

**Notifications:** `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`

**Admin:**
- `GET /admin/overview`
- `GET /admin/doctors`, `GET /admin/doctors/{id}`, `POST /admin/doctors/{id}/approve|reject|suspend|reinstate`, `POST /admin/doctors/invite`
- `GET|POST /admin/ashas`, `POST /admin/ashas/import`, `PATCH /admin/ashas/{id}`
- `POST /admin/users/{id}/reset-password|revoke-sessions`, `GET /admin/users`
- CRUD `/admin/facilities`, `/admin/villages` (+ import)
- `GET /admin/audit`, `GET /admin/break-glass`, `POST /admin/break-glass/{id}/review`
- `GET /admin/alerts`, `POST /admin/alerts/{id}/ack|resolve`, `GET /admin/analytics/*`
- `GET /admin/automation/jobs`, `POST /admin/automation/jobs/{id}/retry|cancel`, `PATCH /admin/automation/settings`
- `GET /admin/ai-usage`, `GET /admin/system`, `POST /admin/broadcasts`

**Internal:** `POST /internal/jobs/{job}` (S)

**Part B sync (defined in §22):** `GET /sync/bootstrap`, `GET /sync/pull`, `POST /sync/push`, `GET /sync/conflicts`, `POST /sync/conflicts/{id}/resolve`

---

## 16. Frontend

### 16.1 Routes
- **Public:** `/`, `/login` (tabs: Citizen/Doctor · ASHA · Admin via `?as=admin`), `/signup`, `/verify/:code`
- **Gated:** `/change-password`, `/onboarding` (language first), `/doctor/apply`, `/doctor/status`
- **Citizen `/c`:** home · card · records · vitals · check · upload · share · appointments · appointments/book · family · assistant · settings
- **ASHA `/a`:** today · households(/:id) · patients(/new, /:id) · visit/:patientId · access-code/:patientId · maternal · immunization · referrals(/:id) · surveillance · map · report · incentives · assistant · settings
- **Doctor `/d`:** dashboard · referrals(/:id) · access · grants · patients/:id · review · consult/:patientId · appointments · availability · ashas · profile
- **Admin `/admin`:** overview · doctors(/:id) · ashas(/new, /import) · facilities · villages · users · audit · break-glass · alerts · analytics · automation · voice · ai-usage · system

**Guards:** RequireAuth → RequireStatus → RequireRole. All are derived from `/auth/me` (never localStorage). Role bundles are lazy chunks, and the server enforces roles regardless.

### 16.2 Design system
- Light theme by default (sunlight), with a dark toggle.
- Colours: primary teal `#0F766E`, accent saffron `#F59E0B`. Risk colours always carry an icon and a label (LOW ✓ `#16A34A`, MEDIUM ! `#CA8A04`, HIGH ▲ `#EA580C`, EMERGENCY ⬣ `#DC2626`).
- Fonts: Noto Sans + Devanagari + Kannada (self-hosted, subset). Base size 16 px (ASHA 18 px). Touch targets ≥ 48 px.
- Bottom tab bar for ASHA and citizens; sidebar for doctors and admins on desktop.
- WCAG 2.2 AA. `prefers-reduced-motion` respected.
- **Components:**
  - Health and triage: RiskBadge, RiskBanner, HealthIdCard, VitalInput, SymptomChips, VitalsChart.
  - Access: AccessCodeCard (big code + QR + read-aloud + countdown), GrantCountdown, CodeInput8, QrScanner.
  - Referrals and automation: ReferralPacketView, ReferralTimeline, AutomationStatusChip (e.g. "AI call: confirmed ✓").
  - Assistant: MicButton (hold-to-talk, waveform), AssistantBubble (text + play).
  - Shared: EmptyState, ConfirmDialog, DataTable.
- **Performance:** the ASHA shell is ≤ 250 KB gzip. Charts and maps load lazily. Target Android Go, 2 GB RAM, slow 3G.

### 16.3 i18n
i18next with kn/hi/en; no literal strings in `features/` (ESLint rule). Clinical strings come from `rules.json`. **A native speaker reviews the kn and hi text before the demo.**

---

## 17. Deployment and environments

### 17.1 Topology
- **Cloudflare Worker** `sahayak-web` (`*.workers.dev` or a custom domain):
  - static assets = `apps/web/dist`
  - `fetch`: `/api/*` → `RENDER_ORIGIN` (adds `X-Forwarded-*` and a shared `X-Edge-Secret` header that the API requires, so the Render URL can't be hit directly from browsers)
  - `scheduled`: cron → signed `POST /api/v1/internal/jobs/*`
- **Render** `sahayak-api` (Docker; health check `/health`; free during dev → **Starter** during demo week). Env vars from §20.
- **Neon** project `sahayak`:
  - branches: `main` (prod), `dev`, `ci` (reset per run)
  - roles: `sahayak_owner` (migrations), `sahayak_app` (runtime, RLS enforced)
  - Object Storage bucket `sahayak-files` (private)
- **Deploy order:** CI green → `alembic upgrade head` (direct URL, owner role) → Render deploy → Worker deploy.

### 17.2 Staying inside free limits
- **Neon:** `/health` never queries the DB. Jobs run every 30 min only in the daytime (≈ 30 wakes/day). Max compute 0.25–0.5 CU. Expect well under 100 CU-hours/month at pilot scale. Storage: text only in Postgres; files in object storage.
- **Render free during dev:** accept cold starts. **Demo week: Starter.**
- **Cloudflare free:** static + proxy + cron are well within the free request limits at pilot scale.
- **Paid APIs:** capped by env (§3.3) and shown in Admin → AI usage.

### 17.3 Local development
`docker compose up` (Postgres 17 + MinIO for S3) · `uv run sahayak dev` · `pnpm --filter web dev` (the Vite proxy mimics the Worker) · `VOICE_MODE=simulate`, `AI_MODE=simulate` by default.

---

## 18. Security and privacy checklist (must pass before demo)
- [ ] No secrets in the repo or bundle (gitleaks in CI). **Old keys from the reference zip are rotated.**
- [ ] Roles are never client-assigned. Doctors need APPROVED. ASHAs are admin-created only.
- [ ] R1–R9 implemented. **The RLS test suite passes** (a direct SQL as `sahayak_app` with a wrong `app.user_id` returns zero rows on every patient table).
- [ ] Leak tests pass (§21.2).
- [ ] Access-code brute-force limits and audits.
- [ ] Voice: tool key plus a per-call token; tools accept no IDs; webhook path secret plus metadata HMAC; transcripts not stored; allowlist in non-prod.
- [ ] Edge secret header required on all API requests (except `/health`).
- [ ] CORS not needed (same-origin). Strict CSP (self + Google Identity + Turnstile + OSM tiles), HSTS, nosniff, Referrer-Policy, Permissions-Policy (mic = self).
- [ ] Uploads: 10 MB, magic-byte type check, re-encode images (strip EXIF/GPS), private bucket, presigned 60 s.
- [ ] Logs mask phones (`98******21`), never contain tokens, codes, temporary passwords or transcripts.
- [ ] **DPDP Act 2023 alignment:** notice at signup in the chosen language; explicit AI-call consent; purpose-bound 24 h grants; access log visible to the patient; export and correction; deletion request flow; grievance contact; no Aadhaar collected.
- [ ] Clinical disclaimer on every AI output; EMERGENCY → 108.

---

## 19. Rate limits (slowapi, keyed by user, with IP fallback)
- Login 10/min/IP; signup 5/hour/IP.
- Access-code redeem 5 wrong per hour per doctor (then a block).
- Access-code generate 20/day per ASHA.
- Assistant 30 turns/day/user.
- OCR 20/day/user.
- `POST /appointments/request-call` 2/day/patient.
- Voice tools: 20 per call.
- Webhook: 60/min.

---

## 20. Configuration (`.env.example`)
```
ENV=development
APP_BASE_URL=http://localhost:5173
DATABASE_URL=postgresql+psycopg://sahayak_app:***@<neon-pooler-host>/sahayak?sslmode=require
DATABASE_URL_DIRECT=postgresql+psycopg://sahayak_owner:***@<neon-direct-host>/sahayak?sslmode=require
JWT_SECRET=                      # ≥32 random bytes, required
EDGE_SECRET=                     # shared with Cloudflare Worker
JOBS_SECRET=                     # HMAC for cron → API
ACCESS_TOKEN_MINUTES=15
REFRESH_DAYS_ASHA=30
REFRESH_DAYS_DEFAULT=14
REFRESH_HOURS_ADMIN=12
ADMIN_REQUIRE_TOTP=true
TOTP_ENCRYPTION_KEY=
GOOGLE_CLIENT_ID=
TURNSTILE_SECRET=                # web gets VITE_TURNSTILE_SITE_KEY
TIMEZONE=Asia/Kolkata

# Storage (S3-compatible: Neon Object Storage, or R2)
S3_ENDPOINT= S3_BUCKET=sahayak-files S3_ACCESS_KEY= S3_SECRET_KEY= S3_FORCE_PATH_STYLE=true

# Automation
AUTOMATION_ENABLED=true
QUIET_HOURS_PUSH=07:00-21:00
QUIET_HOURS_VOICE=09:00-19:00

# Voice (OmniDimension)
VOICE_ENABLED=true
VOICE_MODE=simulate              # simulate | live
OMNIDIM_API_KEY=
OMNIDIM_AGENT_ID=
OMNIDIM_FROM_NUMBER_ID=          # optional
VOICE_TOOL_KEY=
VOICE_WEBHOOK_PATH_SECRET=
VOICE_META_KEY=
VOICE_ALLOWED_NUMBERS=+91XXXXXXXXXX   # required when VOICE_MODE=live outside production
VOICE_MAX_CALL_MINUTES=1.5
VOICE_TOTAL_MINUTES_CAP=1.5      # ≈ ₹10 balance; raise after top-up
VOICE_RATE_USD_PER_MIN=0.063
VOICE_RESERVE_FOR_PRIORITY1=0
VOICE_KEEP_TRANSCRIPT=false

# Speech & AI
AI_MODE=live                     # simulate | live
SARVAM_API_KEY=
SARVAM_STT_MODEL=saaras:v3       # verify latest name in Sarvam docs at setup
SARVAM_TTS_MODEL=bulbul:v3
SARVAM_LLM_MODEL=sarvam-105b
ASSEMBLYAI_API_KEY=              # optional fallback (en/hi)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
STT_MONTHLY_CAP_INR=200
TTS_MONTHLY_CAP_INR=200
LLM_MONTHLY_CAP_INR=200
OCR_MONTHLY_CAP_INR=200

# Web push
VAPID_PUBLIC_KEY= VAPID_PRIVATE_KEY= VAPID_SUBJECT=mailto:you@example.com
```
`core/config.py` validates everything at startup. For example, live voice without an allowlist in a non-prod environment is a startup error.

---

## 21. Testing and quality gates

### 21.1 Tooling
- API: ruff, mypy strict, pytest with Postgres (docker or the Neon `ci` branch), with RLS enabled in tests.
- Web: tsc strict, ESLint, vitest, Playwright.
- Rules: schema check + parity vectors.

### 21.2 Required suites
1. **Unit:** ids/check digits, security, rules engine, EDD/ANC/UIP schedules, slot computation, channel policy (table-driven), budget math, workflow functions.
2. **API:** every endpoint, happy path + validation + error codes.
3. **Authz matrix:** role × endpoint × ownership/grant state → expected status. Includes: a citizen gets 404/403 on every `/asha`, `/doctor` and `/admin` route; an unapproved doctor is blocked; an expired grant returns 404; a revoked grant returns 404; a used code is invalid.
4. **Leak suite** (the most important one):
   - Seed two villages, two ASHAs, two doctors and two citizens with patients.
   - For **every** GET endpoint, call it as each actor and assert that no payload contains a `patient_id`, `health_id`, name or phone outside that actor's scope. This uses a recursive JSON scanner against the forbidden-value sets.
   - Also run against search, list, timeline, packet, file and assistant answers.
5. **RLS suite:** connect as `sahayak_app` with crafted `app.*` settings and assert zero rows across all patient tables for out-of-scope actors, and the correct rows in scope.
6. **Access-code lifecycle:** generate → redeem → access works for 24 h (time-travelled with freezegun) → expires at 24 h + 1 s → extension → revoke → reuse fails → brute-force block.
7. **Automation:** event → jobs planned (dedupe) → dispatch picks the correct channel for each preference matrix → acks stop escalation → reschedule re-plans → cancel cancels → no-show flow → referral auto-booking incl. no-slot and race.
8. **Voice (simulate):** all scenarios in §12.6, plus a tool call with an expired token, a wrong tool, a replayed webhook, a bad signature, budget exhaustion and the kill switch, the needs-review mismatch, and a missing webhook.
9. **Assistant:** intents in kn/hi/en (fixtures), the emergency keyword path, the confirmation gate for writes, scope (a citizen asking about another person's data → refusal), cap degradation.
10. **E2E golden journeys (Playwright):**
    - (a) Admin creates an ASHA → first login, language picked.
    - (b) The ASHA registers a pregnant patient → the visit flags EMERGENCY → urgent referral → a slot is auto-booked → the doctor sees the packet → opens the full record (24 h) → responds → the ASHA sees the advice and gets a follow-up task.
    - (c) The ASHA generates a code → the doctor redeems it → views the ASHA records → after 24 h (clock moved) access is denied.
    - (d) A citizen signs up in Kannada → books a doctor → reminder jobs planned → simulated call confirms → the doctor dashboard shows "confirmed ✓".
    - (e) A citizen tries `/d` and `/admin` URLs and APIs → blocked.
    - (f) Assistant: "ನನ್ನ ಮುಂದಿನ ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಯಾವಾಗ?" ("When is my next appointment?") → the correct answer with audio.

### 21.3 Structural guards
- Every non-public route has an authz dependency.
- Every route has a response model.
- An AST scan finds no bare `except` and no `print`.
- Every patient-scoped table has `FORCE ROW LEVEL SECURITY` (a migration test).
- No adapter is called outside its gated wrapper.

### 21.4 Definition of Done
Spec implemented · types generated · tests green (including leak/RLS for any new endpoint) · kn/hi/en strings · loading/empty/error states · audit events · no untracked TODOs.

---

## 22. Part B — Offline-first (built after Part A is accepted)

The design is carried over from v1.0 and stays valid. In summary:
- **Who:** ASHA full local-first; citizen read-only cache (card, records) + queued self-vitals; doctor read cache only.
- **Client:** Dexie DB `sahayak_v1` mirrors the ASHA's scoped entities plus an `outbox` plus a `files_queue`. The UI reads only from Dexie (`useLiveQuery`). Every local write puts the row and appends an outbox op in one transaction.
- **Protocol:**
  - `GET /sync/bootstrap` (scoped snapshot), `GET /sync/pull?cursor` (from `change_log`), `POST /sync/push`
  - Batches of ≤ 100 ops, each op has a client UUIDv7 `op_id`, plus `base_version` and a `base` field snapshot.
  - Results per op: applied | duplicate | conflict | rejected.
- **Server:** idempotent by `op_id`; **the same services and RLS as REST**; append-only entities never conflict; mutable entities use a field-level merge (apply when server value == client base, else conflict row); one savepoint per op.
- **Offline triage:** the TS rules engine (already shipped in Part A) works offline. Pre-generated advice audio (§13.4) is precached.
- **Offline access codes:** an ASHA can *show* the last generated code and pre-generate up to 3 codes per patient while online; the doctor still needs to be online to redeem.
- **Offline automation:** none on the device. Automations run when sync delivers the events (e.g. an offline referral auto-books on sync; the ASHA sees "Booking pending sync").
- **PIN lock:** 6-digit, PBKDF2 hash on the device only, 30-day maximum offline window, 5 failures → online login required; the outbox is never lost.
- **PWA:** Workbox (app shell, fonts, rules, audio), Background Sync, update prompt, `navigator.storage.persist()`.
- **Sync Centre UI:** pending/failed ops, conflicts, last sync, storage, rules version.
- **Tests:** offline E2E (Playwright `setOffline`), duplicate replay, killed connection mid-push, conflict cases, 7-day offline soak with 500 ops.

---

## 23. Demo script (4 minutes) and judge Q&A

1. **(0:00)** Problem → the closed-loop slide.
2. **(0:30) Admin:** approve a private doctor; issue ASHA credentials (slip PDF).
3. **(1:00) ASHA phone (Kannada UI):**
   - Visit a pregnant woman → BP 150/100 + headache → **EMERGENCY** read aloud in Kannada → refer.
   - The packet is built, the CHC doctor is alerted, and an access code is created.
4. **(1:40) Doctor:** referral inbox → the packet shows the reason + full history → "Open full record (24 h)" → ASHA visit records visible → respond with advice + follow-up → the ASHA's task appears.
5. **(2:20) Automation:**
   - The citizen's appointment shows "AI call: pending".
   - **One live Omnidim call to the presenter's phone in Kannada:** reminder → "move it to Friday" → the tool reschedules → the doctor dashboard updates live.
6. **(3:00) Citizen:** taps the mic → asks in Kannada "When does my ASHA visit?" → spoken answer. Then tries to open `/d` → blocked.
7. **(3:30) Admin:** voice budget (minutes used), automation monitor, outbreak alert.
8. **(3:50) Close:** safety, privacy (24 h codes, RLS, audit), automation, cost (runs on free tiers), and the roadmap to offline-first (Part B).

**Q&A prep:**
- **Why do 24 h codes beat permanent sharing?** Purpose limitation plus DPDP alignment, with access visible to the patient.
- **What if the AI books wrongly?** Bookings happen only through validated tool calls with race-safe constraints. Mismatches go to a review queue, plus an ASHA verification task.
- **Call cost?** About $0.063/min. Calls are used only for no-smartphone patients and high-priority cases; push/in-app first; budget guard.
- **Leaks?** Four layers: role gates, policies, RLS and DTO redaction, plus automated leak tests.
- **Offline?** Part B design is ready; the same rules engine already runs in the browser.
- Be honest about any limitation; claim nothing that isn't built.

---

## 24. Build plan

**Part A — online product**

| Phase | Content | Acceptance |
|---|---|---|
| A0 Foundation | Monorepo; docker compose; FastAPI skeleton, config, errors, logging; Alembic; Neon roles + RLS scaffolding (`set_config` per transaction); Cloudflare Worker (assets + proxy + edge secret); web scaffold (Tailwind v4, shadcn, router, i18n kn/hi/en, fonts); OpenAPI client generation; CI; rules engine skeleton + parity | Deployed "hello" on Worker → Render → Neon; RLS smoke test; CI green |
| A1 Identity & admin | Auth (password, Google, refresh, TOTP), Turnstile, preferences/language onboarding, ASHA issuance + slips, doctor application + verification, audit log, authz matrix + route guards | E2E (a); citizen blocked from other dashboards |
| A2 Patients & ASHA core | Villages/facilities, households, patients + Health ID, encounters/observations, full rules engine (≥ 60 vectors), visit wizard, tasks, surveillance, files + OCR + confirm | Visit → triage works; parity 100%; leak + RLS suites for these endpoints |
| A3 Access & referrals | Access codes + 24 h grants + extension + revoke + break-glass + access log; referrals + packets + PDF; doctor referral inbox + patient 360° + review queue | E2E (c) + the referral half of (b); code lifecycle tests |
| A4 Doctor & appointments | Availability, slots, appointments (no double book), consultations + prescription PDF, follow-ups → ASHA tasks, doctor↔ASHA contacts | E2E (b) complete |
| A5 Maternal & child | Pregnancies, ANC, UIP schedule, daily plan job | Schedule unit tests; Today plan correct |
| A6 Automation engine | `domain_events`, workflows (§11.3), channel policy, `message_jobs`/deliveries, Web Push, in-app inbox, Cloudflare cron → jobs, Automation Monitor | Automation suite green; reminders observable end-to-end |
| A7 Voice | Omnidim adapter, agent prompt + tools + webhook, simulate mode, budget guard, Voice Centre, one live allow-listed test call | Voice simulate suite green; one real call succeeds and reconciles |
| A8 Assistant | Sarvam STT/TTS/LLM adapters + simulators, intents, guardrails, confirm gate, TTS cache + pre-generation, Gemini fallback | E2E (f); caps degrade gracefully |
| A9 Citizen app polish + analytics | Citizen screens complete, admin analytics/outbreak, monthly report PDF, AI usage page | E2E (d), (e) |
| A10 Hardening | Security checklist, performance budgets, accessibility, native-language review, seed-demo, demo rehearsal ×2 | All §18 boxes ticked |

**Part B — offline-first:** B1 Dexie + repos + outbox · B2 sync protocol (server + client) · B3 offline triage + audio precache + PIN lock · B4 PWA hardening + Sync Centre · B5 offline E2E + chaos tests. Acceptance: §22 tests green; the ASHA journey (b) works fully in airplane mode and syncs correctly.

---

## 25. Seed / demo data
- Dharwad district: PHC Garag, CHC Kalghatgi, DH Dharwad, 1 private clinic (Hubballi); 6 villages.
- Accounts: 1 admin, 3 ASHAs, 3 doctors (2 approved govt, 1 private pending), 5 citizens with mixed language and smartphone preferences.
- About 60 patients: 6 pregnancies (2 high-risk), 10 children with partial vaccinations, a fever-with-rash cluster, 3 weeks of history.
- **All seed phone numbers are fake** `+91 90000 000xx` and **never dialled** (the allowlist enforces this).

---

## 26. Decisions needing your approval

| # | Decision | Default |
|---|---|---|
| Q1 | Render plan for demo week | **Starter (~$7/mo)** during demo/judging; free during dev |
| Q2 | Custom domain | Not needed (`*.workers.dev` works). Optional later. |
| Q3 | Voice budget | Live calls only to your own allow-listed number; `VOICE_TOTAL_MINUTES_CAP=1.5` until you top up (minimum ₹1,900 + GST) |
| Q4 | Object storage | Neon Object Storage (beta) with R2 as a config fallback |
| Q5 | Languages | Kannada, Hindi, English |
| Q6 | Reviewers | Name a native-language reviewer and a doctor to review `rules.json` |
| Q7 | Demo date | Needed so the phases can be time-boxed |
| Q8 | Email channel | Off in v1 (push + in-app + voice + ASHA fallback) |

---

## 27. Changelog
- **2.0 (2026-12-03):** Hosting (Cloudflare/Render/Neon + Neon Object Storage); Omnidim voice with simulate mode and budget guard; Sarvam STT/TTS/LLM; use/don't-use evidence table; preferred language captured at profile creation; automation engine and reminder catalogue; access codes with 24 h grants (ASHA-generated); referral packets; four-layer access control with Postgres RLS; leak test suite; build order Part A (online) → Part B (offline).
- **1.0 (2026-12-03):** Initial spec from the reference audit.

---

## Appendix A — UIP immunization schedule seed
*Verify against the current MoHFW/state schedule before the demo; the schedule is configured in `rules.json`.*

| Age | Vaccines |
|---|---|
| Birth | BCG, OPV-0, Hep B birth dose |
| 6 weeks | OPV-1, Penta-1, RVV-1, fIPV-1, PCV-1 |
| 10 weeks | OPV-2, Penta-2, RVV-2 |
| 14 weeks | OPV-3, Penta-3, RVV-3, fIPV-2, PCV-2 |
| 9–12 months | MR-1, PCV-Booster, JE-1 (endemic), Vit A-1, fIPV-3 (where introduced) |
| 16–24 months | MR-2, JE-2 (endemic), DPT-B1, OPV-B, Vit A-2 (then every 6 months to 5 years) |
| 5–6 years | DPT-B2 |
| 10 and 16 years | Td |
| Pregnancy | Td-1, Td-2 / booster |

## Appendix B — ANC and pregnancy rules seed
- EDD = LMP + 280 days. ANC visits per `rules.json` (minimum 4; the guideline recommends 8 contacts).
- **High-risk** if any apply: age < 18 or > 35; Hb < 11 (< 7 is an emergency); BP ≥ 140/90; previous C-section; previous stillbirth; multiple pregnancy; height < 145 cm; diabetes/GDM; heart, kidney or thyroid disease; Rh-negative.
- **Danger signs → EMERGENCY:** bleeding; severe headache + blurred vision + swelling; convulsions; severe abdominal pain; reduced foetal movement; leaking fluid before 37 weeks; high fever; breathlessness.

## Appendix C — Omnidim agent prompt skeleton (stored in `voice/scripts/agent_prompt.md`)
```
You are "Sahayak", a polite health-service assistant calling on behalf of {{facility_name}} and ASHA {{asha_name}}.
Speak only in {{language}} (simple words, short sentences). Total call under 60 seconds.
1) Ask: "Am I speaking with {{patient_first_name}} or a family member?" If not, apologise and end. Set outcome WRONG_PERSON.
2) Only after confirmation, state the purpose for call_type {{call_type}}.
3) Use ONLY the provided tools; always pass call_token exactly as given. Read back the tool's "message".
4) Never diagnose, never suggest medicines, never discuss reports or other people.
5) If the person mentions bleeding, fits, breathing trouble, unconsciousness, severe pain or high fever:
   call report_danger_sign, say "Please call 108 now or go to the nearest hospital", then end.
6) If unsure or the person asks something else: call request_asha_callback and end politely.
```
