# Sahayak AI — Build Contracts (4-member, 4-hour build) · v1 FROZEN

**What this is:** the exact interfaces that let 4 people with 4 AI agents (Claude Code, Cursor, Antigravity) build separate parts and plug them together without mismatches.

**Precedence:**
1. `CONTRACTS.md` + `packages/contracts/src/types.ts` + `apps/api/app/contracts/schemas.py` + `apps/api/app/intelligence/public.py`. These define **shapes and names**.
2. `SPEC.md` defines **behaviour, security and quality**.
3. Your role prompt in `AGENT_PROMPTS.md`.

Contracts win on names and shapes. The spec wins on security. **Nobody edits SPEC.md.** Contracts change only through `CONTRACT_CHANGES.md` (§11).

---

## 1. Scope of this 4-hour build (the core care loop, production quality)

**IN (must work end-to-end and be deployed):**
1. Auth for 4 roles: email/username/ASHA-ID + password, refresh cookie, forced password change. The **admin creates ASHAs** (credential slip). **Doctor application → admin approval.**
2. Citizen onboarding with **language first** (kn/hi/en) + preferences (smartphone, AI-call consent).
3. ASHA: patient registration (incl. pregnancy), visit (vitals + symptom chips) → **rules triage** → advice → **referral with full-history packet**; **generate a patient access code**; Today list; referral tracker with the doctor's response.
4. Doctor: referral inbox + packet → **open record (24 h grant)**; **redeem an access code → 24 h access**; patient 360° (including ASHA records); review queue; consultation + prescription; respond to a referral with advice + follow-up (→ ASHA task); availability; today's appointments.
5. Citizen: home, Health ID card (QR), records, vitals, book a doctor (slots), my appointments, access log + revoke, **AI assistant (voice/text in own language)**.
6. Automation: on referral → auto-book (URGENT/ROUTINE) + notify. Appointment reminders (in-app + push). **Omnidim voice reminder** (simulate mode + **one live allow-listed call**). Follow-up → ASHA task.
7. Admin: overview, doctor verification, ASHA management + slips, audit viewer, voice centre (budget/kill switch/test call), automation monitor.
8. Security: role gates + policy layer + **Postgres RLS** + redaction + **leak tests**.
9. Deploy: Cloudflare Worker (web + /api proxy + cron) → Render (API) → Neon (DB + object storage). Demo seed.

**OUT of this build (later, per SPEC.md):** Part B offline-first, households, ANC/immunization trackers, surveillance/outbreaks, monthly report, OCR upload, TOTP (admin TOTP is behind `ADMIN_REQUIRE_TOTP=false` in dev), Google login (P2 stretch, `features.google_login=false`), break-glass UI (API only, P2), email, inbound calls.

**Priorities:** P0 = the demo path cannot work without it. P1 = required for the "robust" claim. P2 = stretch. Build P0 first, then P1. **Never start P2 while any P0/P1 item in your list is open.**

---

## 2. Team, tools and ownership (write ONLY inside your paths)

| Agent | Human + tool | Owns (write access) | Mission |
|---|---|---|---|
| **A — Backend Core** | Member 1 · Claude Code | `apps/api/**` **except** `apps/api/app/intelligence/**` and `apps/api/app/modules/appointments/**`. Also owns `apps/api/pyproject.toml`, `alembic/**`, `app/contracts/schemas.py` (frozen, edits only via §11) | DB, auth, admin, patients, encounters, access codes/grants, referrals + packets, consultations, tasks, notifications, audit, authz + RLS, leak tests, seed |
| **B — Intelligence, Scheduling & Voice** | Member 2 · Claude Code | `apps/api/app/intelligence/**`, `apps/api/app/modules/appointments/**`, `packages/clinical-rules/**`, `infra/cloudflare-worker/**`, `apps/web/src/features/assistant/**` | Rules engine (Py + TS), appointments/availability/slots, automation (events → jobs → in-app/push/voice), Omnidim, Sarvam assistant (API + UI), cron, deploy |
| **C — Web Shell + Citizen + Admin** | Member 3 · Cursor | `apps/web/**` **except** `src/features/asha/**`, `src/features/doctor/**`, `src/features/assistant/**`. Owns `apps/web/package.json`, `e2e/**` | App shell, design system, auth + onboarding screens, i18n infra, API client + mocks, citizen app, admin app, Playwright E2E, contract check |
| **D — Web ASHA + Doctor** | Member 4 · Antigravity | `apps/web/src/features/asha/**`, `apps/web/src/features/doctor/**` | All ASHA and doctor screens |

**Shared, frozen (nobody edits without §11):** `packages/contracts/**`, `apps/api/app/contracts/schemas.py`, `apps/api/app/intelligence/public.py` (B may replace the function **bodies** only), `CONTRACTS.md`, `SPEC.md`, `AGENT_PROMPTS.md`.

**Root files** (`README.md`, `.gitignore`, `.env.example`, `docker-compose.yml`, `.github/**`, `CLAUDE.md`, `.cursor/rules/**`) are created by A at T0. After Checkpoint 1, only A edits them; others request changes via §11.

---

## 3. Repository layout (created at T0)

```
sahayak-ai/
├── SPEC.md  CONTRACTS.md  AGENT_PROMPTS.md  CONTRACT_CHANGES.md  README.md
├── .env.example  .gitignore  docker-compose.yml   (postgres:17 + minio, local fallback only)
├── CLAUDE.md                ← shared base rules (copy of AGENT_PROMPTS.md §2) for Claude Code
├── .cursor/rules/base.mdc   ← same base rules for Cursor (alwaysApply: true)
├── packages/
│   ├── contracts/src/types.ts                ← FROZEN
│   └── clinical-rules/ (B) rules.json, schema.json, vectors/*.json, ts/engine.ts, ts/engine.test.ts
├── infra/cloudflare-worker/ (B) wrangler.jsonc, src/index.ts, package.json
├── apps/api/ (A; B in its folders)
│   ├── pyproject.toml  alembic.ini  alembic/versions/  Dockerfile  render.yaml
│   └── app/
│       ├── main.py               (A) app factory; auto-includes every `router` found in app/modules/*/router.py and app/intelligence/*/router.py (explicit discovery; import error = crash with log)
│       ├── cli.py                (A) seed-demo, create-admin
│       ├── contracts/schemas.py  FROZEN
│       ├── core/                 (A) config, errors, logging, security, ids, ratelimit, time
│       ├── db/                   (A) base, session (RLS vars), rls.sql
│       ├── authz/                (A) deps.py, policies.py, redaction.py
│       ├── modules/<domain>/     (A) models.py schemas-glue service.py router.py
│       ├── modules/appointments/ (B)
│       └── intelligence/         (B) public.py (FROZEN signatures), clinical/, automation/, voice/, assistant/, jobs/, adapters/
│   └── tests/ (A: tests/core/**, B: tests/intelligence/**, tests/appointments/**)
└── apps/web/ (C; D in features/asha + features/doctor; B in features/assistant)
    ├── package.json  vite.config.ts  index.html  tsconfig.json
    └── src/
        ├── main.tsx  app/ (router, providers, guards, layouts)          (C)
        ├── lib/ (http, auth, i18n, format, query, mocks)                 (C)
        ├── components/ui/* (shadcn) components/common/*                  (C)
        ├── features/auth|citizen|admin/                                  (C)
        ├── features/asha/  features/doctor/                              (D)
        ├── features/assistant/                                           (B)
        └── locales/{en,kn,hi}/{common,auth,citizen,admin,asha,doctor,assistant}.json  (each namespace owned by the feature owner; common/auth by C)
```

**Path aliases (web):** `@/*` → `src/*`, `@contracts` → `../../packages/contracts/src/types.ts`, `@rules` → `../../packages/clinical-rules`. Vite `server.fs.allow: ["../.."]`.

---

## 4. Locked dependencies (installed at T0; adding one needs §11)

**API (A installs at T0, including B's needs):** fastapi, uvicorn[standard], pydantic>=2, pydantic-settings, sqlalchemy>=2, psycopg[binary]>=3, alembic, argon2-cffi, pyjwt, python-multipart, httpx, boto3, slowapi, uuid-utils (UUIDv7), fpdf2, qrcode, pywebpush, google-auth; dev: pytest, pytest-cov, freezegun, ruff, mypy, respx.

**Web (C installs at T0, including D's and B's needs):** react, react-dom, react-router-dom, @tanstack/react-query, zod, react-hook-form, @hookform/resolvers, i18next, react-i18next, recharts, lucide-react, sonner, qrcode.react, @yudiel/react-qr-scanner, date-fns, clsx, tailwind-merge, class-variance-authority, tailwindcss (v4) + @tailwindcss/vite, shadcn/ui; dev: typescript, vite, @vitejs/plugin-react, vitest, @testing-library/react, @playwright/test, eslint (+ react-hooks, i18next plugin), vite-plugin-pwa.

**shadcn components added at T0 by C:** button, input, label, textarea, select, checkbox, switch, radio-group, card, badge, dialog, alert-dialog, sheet, tabs, table, dropdown-menu, avatar, separator, skeleton, tooltip, progress, scroll-area, sonner, form, calendar, popover, command.

---

## 5. API endpoint contract

Base `/api/v1`. All types are from `types.ts` / `schemas.py`. Auth is a Bearer access token. "Roles" lists who may call. **Out-of-scope patient → 404.** Lists return plain arrays unless the type says `Page<T>`.

### 5.1 Owner A

| # | Method & path | Roles | Request | Response | P |
|---|---|---|---|---|---|
| A1 | GET `/health` | public | — | `{status:"ok"}` (no DB) | P0 |
| A2 | POST `/auth/register` | public | RegisterRequest | AuthResponse | P0 |
| A3 | POST `/auth/login` | public | LoginRequest | AuthResponse | P0 |
| A4 | POST `/auth/refresh` | cookie | — | AuthResponse | P0 |
| A5 | POST `/auth/logout` | any | — | Ok | P0 |
| A6 | POST `/auth/change-password` | any (incl. INVITED) | ChangePasswordRequest | AuthResponse | P0 |
| A7 | GET `/auth/me` | any | — | Me | P0 |
| A8 | GET `/users/username-available?u=` | public | — | UsernameAvailability | P1 |
| A9 | POST `/onboarding/citizen` | citizen | CitizenOnboardingRequest | Me | P0 |
| A10 | PATCH `/me/preferences` | any | PreferencesUpdate | Me | P1 |
| A11 | GET `/facilities?district=&type=&ownership=` | any | — | Facility[] | P0 |
| A12 | GET `/villages?district=&q=` | any | — | Village[] | P0 |
| A13 | GET/POST `/doctor/application` | doctor (any status) | DoctorApplicationRequest | DoctorApplication | P0 |
| A14 | GET `/admin/overview` | admin | — | AdminOverview | P1 |
| A15 | GET `/admin/doctors?status=` | admin | — | DoctorApplication[] | P0 |
| A16 | POST `/admin/doctors/{user_id}/approve` · `/reject` · `/suspend` | admin | DecisionRequest | DoctorApplication | P0 |
| A17 | GET `/admin/ashas` | admin | — | AshaSummary[] | P0 |
| A18 | POST `/admin/ashas` | admin | AdminCreateAshaRequest | CredentialSlip | P0 |
| A19 | POST `/admin/users/{user_id}/reset-password` | admin | — | CredentialSlip | P1 |
| A20 | GET `/admin/slips/{slip_id}.pdf` | admin (10-min single-use link) | — | application/pdf | P1 |
| A21 | GET `/admin/audit?patient_id=&actor_id=&cursor=` | admin | — | Page<AuditEntry> | P1 |
| A22 | GET `/me/patients` | citizen | — | Patient[] (self + dependents) | P0 |
| A23 | POST `/me/dependents` | citizen | CreatePatientRequest | Patient | P2 |
| A24 | GET `/asha/patients?q=&village_id=` | asha | — | Patient[] | P0 |
| A25 | POST `/patients` | asha | CreatePatientRequest | Patient | P0 |
| A26 | GET `/patients/{id}` · PATCH | citizen-owner, asha-scope, doctor-grant | UpdatePatientRequest | Patient | P0 |
| A27 | GET `/patients/{id}/summary` | citizen-owner, asha-scope, doctor-grant | — | PatientSummary (role-shaped) | P0 |
| A28 | GET `/patients/{id}/observations?code=` · POST (body `ObservationInput[]`) | same (POST: citizen self, asha, doctor-grant) | ObservationInput[] | Observation[] | P0 |
| A29 | POST `/encounters` | asha, doctor-grant | CreateEncounterRequest | Encounter (server re-runs `evaluate_triage`; HIGH/EMERGENCY → review PENDING) | P0 |
| A30 | GET `/patients/{id}/encounters` | same as A27 | — | Encounter[] | P0 |
| A31 | GET `/asha/today` | asha | — | AshaToday | P0 |
| A32 | POST `/access-codes` | asha-scope, citizen-owner | AccessCodeCreateRequest | AccessCodeCreated | P0 |
| A33 | GET `/patients/{id}/access-codes` | asha-scope, citizen-owner | — | AccessCodeInfo[] | P1 |
| A34 | POST `/access-codes/{id}/revoke` | creator, citizen-owner | — | AccessCodeInfo | P1 |
| A35 | POST `/doctor/access/redeem` | doctor APPROVED | RedeemRequest | AccessGrant | P0 |
| A36 | GET `/doctor/grants` | doctor | — | AccessGrant[] (active) | P0 |
| A37 | POST `/patients/{id}/grants/{grant_id}/revoke` | asha-scope, citizen-owner | — | AccessGrant | P1 |
| A38 | GET `/patients/{id}/access-log` | asha-scope, citizen-owner | — | AccessLogEntry[] | P1 |
| A39 | POST `/doctor/access/break-glass` | doctor APPROVED | BreakGlassRequest | AccessGrant | P2 |
| A40 | POST `/referrals` | asha | CreateReferralRequest | Referral (creates packet + REFERRAL access code + emits REFERRAL_CREATED) | P0 |
| A41 | GET `/asha/referrals` | asha | — | Referral[] | P0 |
| A42 | GET `/doctor/referrals?status=&urgency=` | doctor APPROVED | — | Referral[] (to their facility or to them) | P0 |
| A43 | GET `/referrals/{id}` · `/referrals/{id}/packet` | receiving doctor, creating asha | — | Referral · ReferralPacket | P0 |
| A44 | POST `/referrals/{id}/acknowledge` | receiving doctor | — | Referral | P0 |
| A45 | POST `/referrals/{id}/open-record` | receiving doctor | — | AccessGrant (redeems the referral code → 24 h) | P0 |
| A46 | POST `/referrals/{id}/respond` | receiving doctor | RespondReferralRequest | Referral (follow-up → ASHA task; emits REFERRAL_RESPONDED) | P0 |
| A47 | POST `/referrals/{id}/close` | receiving doctor | — | Referral | P1 |
| A48 | GET `/doctor/dashboard` | doctor APPROVED | — | DoctorDashboard | P0 |
| A49 | GET `/doctor/review-queue` | doctor APPROVED | — | TriageAssessment[] | P1 |
| A50 | POST `/triage/{id}/review` | doctor-grant | ReviewRequest | TriageAssessment | P1 |
| A51 | POST `/consultations` | doctor-grant | CreateConsultationRequest | Consultation (emits CONSULTATION_SIGNED) | P0 |
| A52 | GET `/patients/{id}/consultations` | same as A27 | — | (Consultation \| ConsultationAshaView)[] | P0 |
| A53 | GET `/tasks?status=` · PATCH `/tasks/{id}` | asha (own) | TaskUpdate | Task[] · Task | P0 |
| A54 | POST `/tasks` | asha, doctor-grant (assigns to the patient's ASHA) | CreateTaskRequest | Task | P1 |
| A55 | GET `/notifications` · POST `/notifications/{id}/read` · POST `/notifications/read-all` | any | — | Notification[] · Ok | P0 |
| A56 | GET `/doctor/ashas` | doctor APPROVED | — | AshaRef[] (ASHAs of patients with an active grant/referral) | P1 |

### 5.2 Owner B

| # | Method & path | Roles | Request | Response | P |
|---|---|---|---|---|---|
| B1 | GET `/meta` | public | — | Meta | P0 |
| B2 | POST `/triage/assess` | citizen (self-check), asha, doctor | TriageInput | TriageResult (no save; may add `llm_explanation` online) | P0 |
| B3 | GET `/doctors?specialization=&practice_type=&language=&district=` | citizen, asha | — | DoctorPublic[] (APPROVED only) | P0 |
| B4 | GET `/doctors/{user_id}/slots?date=YYYY-MM-DD` | citizen, asha | — | Slot[] | P0 |
| B5 | POST `/appointments` | citizen (own patients), asha (scope) | BookAppointmentRequest | Appointment (409 SLOT_TAKEN on race) | P0 |
| B6 | GET `/me/appointments` | citizen | — | Appointment[] | P0 |
| B7 | GET `/doctor/appointments?date=` | doctor APPROVED | — | Appointment[] | P0 |
| B8 | POST `/appointments/{id}/cancel` | booker, citizen-owner, doctor | CancelRequest | Appointment | P0 |
| B9 | POST `/appointments/{id}/reschedule` | booker, citizen-owner | RescheduleRequest | Appointment | P1 |
| B10 | PATCH `/appointments/{id}` | doctor | AppointmentStatusUpdate | Appointment | P1 |
| B11 | GET/PUT `/doctor/availability` | doctor APPROVED | PutAvailabilityRequest | AvailabilityRule[] | P0 |
| B12 | POST `/appointments/request-call` | citizen | RequestCallRequest | VoiceCall | P2 |
| B13 | POST `/voice/tools/{tool}` | Omnidim (X-Sahayak-Voice-Key + call_token) | per SPEC §12.4 | `{ok, message}` | P0 |
| B14 | POST `/voice/webhook/{path_secret}` | Omnidim | Omnidim payload | Ok | P0 |
| B15 | GET `/admin/voice/summary` · GET `/admin/voice/calls` | admin | — | VoiceBudget · VoiceCall[] | P0 |
| B16 | PATCH `/admin/voice/budget` | admin | VoiceBudgetUpdate | VoiceBudget | P1 |
| B17 | POST `/admin/voice/test-call` | admin | TestCallRequest | VoiceCall (allow-listed numbers only) | P0 |
| B18 | GET `/admin/automation/jobs?status=` · POST `/admin/automation/jobs/{id}/retry` · `/cancel` | admin | — | MessageJob[] · MessageJob | P1 |
| B19 | POST `/internal/jobs/{job}` | Cloudflare cron (HMAC) | — | `{processed:int}` | P0 |
| B20 | POST `/assistant/turn` | citizen, asha | AssistantTextTurn (JSON) **or** multipart `audio` + `patient_id` | AssistantTurnResponse | P0 |
| B21 | POST `/assistant/confirm/{action_id}` | citizen, asha | — | AssistantConfirmResponse | P1 |
| B22 | GET `/assistant/audio/{file_id}` | owner | — | audio/mpeg (authz-checked) | P0 |
| B23 | GET `/push/vapid-public-key` · POST `/push/subscribe` | any | PushSubscribeRequest | `{key}` · Ok | P1 |

### 5.3 Conventions every endpoint follows
- **Errors:** `ApiError` envelope with `ErrorCode`. 422 → `VALIDATION_ERROR` (FastAPI's default handler is replaced).
- **Datetimes** are UTC ISO-8601 with `Z`. **Phones** are `+91XXXXXXXXXX`. **Codes** are uppercased, with the hyphen optional on input.
- **Refresh cookie:** `sahayak_rt`, `httpOnly; Secure (prod); SameSite=Lax; Path=/api/v1/auth`. Access token lifetime is 15 min.
- **Pagination** (only where `Page<T>`): `?cursor=&limit=` (default 25, max 100).

---

## 6. Database (A creates ALL tables in migration `0001_initial` at T0, including B's tables)

Columns follow SPEC.md §9. **Only A creates migrations.** B requests columns via §11.

**A's tables:**
- users, user_preferences, doctor_profiles, asha_profiles, asha_villages, sessions, facilities, villages
- patients (+ preference columns, `is_pregnant`, `gestation_weeks`), encounters, observations, triage_assessments
- referrals, referral_packets, consultations (prescription as jsonb)
- access_codes, access_grants, tasks, notifications, audit_log, credential_slips, domain_events

**B's tables:**
- doctor_availability, appointments (partial unique index `(doctor_user_id, slot_start) WHERE status <> 'CANCELLED'`)
- message_jobs, message_deliveries, push_subscriptions
- voice_calls, voice_tool_invocations, voice_budget (singleton row seeded), voice_webhook_events
- assistant_turns, tts_cache, job_runs

**RLS:**
- App role `sahayak_app`. `FORCE ROW LEVEL SECURITY` on all patient-scoped tables: patients, encounters, observations, triage_assessments, referrals, referral_packets, consultations, access_codes, access_grants, appointments, tasks, voice_calls, assistant_turns.
- The policy function is `app.can_read_patient(uuid)`, a `SECURITY DEFINER` function. It reads `app.user_id`, `app.role` and `app.voice_call_id` (set per transaction by `db/session.py`).
- Role `system` = all rows (jobs only). Role `voice` = only the patient bound to `app.voice_call_id`.

---

## 7. Backend internal interfaces (Python) — call ONLY these across the A/B boundary

### 7.1 Provided by B → used by A
`app/intelligence/public.py` (frozen signatures):
```python
def evaluate_triage(inp: TriageInput) -> TriageResult   # pure, deterministic
def rules_version() -> str
```

### 7.2 Provided by A → used by B (A delivers these by Checkpoint 1 with these exact signatures)
```python
# app/authz/deps.py
@dataclass(frozen=True)
class Actor: user_id: UUID | None; role: Literal["citizen","asha","doctor","admin","system","voice"]; voice_call_id: UUID | None = None
def get_actor() -> Actor                                  # FastAPI dependency (validates token, loads user, sets RLS vars)
def require_role(*roles: str, verified_doctor: bool = False) -> Callable   # FastAPI dependency factory
# app/authz/policies.py
def assert_can_read_patient(db: Session, actor: Actor, patient_id: UUID) -> None   # raises NotFound
def assert_can_write_clinical(db: Session, actor: Actor, patient_id: UUID) -> None
# app/db/session.py
def get_db() -> Iterator[Session]                         # dependency; one transaction per request
def system_session() -> ContextManager[Session]           # app.role='system'
def voice_session(call_id: UUID) -> ContextManager[Session]  # app.role='voice'
# app/core/errors.py
class AppError(Exception): code: ErrorCode; status: int; message: str
class NotFound(AppError) ; class Forbidden(AppError) ; class Conflict(AppError) ; class SlotTaken(Conflict) ; class BudgetExhausted(AppError)
# app/modules/events/service.py
def emit(db: Session, type: EventType, payload: dict) -> None   # inserts domain_events row in caller's transaction
EventType = Literal["REFERRAL_CREATED","REFERRAL_RESPONDED","CONSULTATION_SIGNED","ACCESS_GRANT_CREATED","PATIENT_REGISTERED",
                    "APPOINTMENT_BOOKED","APPOINTMENT_RESCHEDULED","APPOINTMENT_CANCELLED"]
# app/modules/notifications/service.py
def notify(db: Session, user_id: UUID, title: str, body: str, link: str | None) -> UUID   # already-localised strings
# app/modules/tasks/service.py
def create_task(db: Session, *, assignee_user_id: UUID, patient_id: UUID | None, type: TaskType, title: str,
                due_date: date, priority: int, source: str, source_ref: str | None = None) -> UUID   # idempotent on source_ref
# app/modules/patients/service.py
@dataclass(frozen=True)
class PatientContact: patient_id: UUID; first_name: str; phone: str | None; preferences: Preferences
                      owner_user_id: UUID | None; assigned_asha_user_id: UUID | None; facility_name: str | None
def get_contact(db: Session, patient_id: UUID) -> PatientContact      # system/voice sessions only
# app/modules/referrals/service.py
def attach_appointment(db: Session, referral_id: UUID, appointment_id: UUID) -> None   # sets status BOOKED
def get_referral_routing(db: Session, referral_id: UUID) -> tuple[UUID, UUID | None, Urgency, UUID]  # (facility_id, to_doctor_id, urgency, patient_id)
# app/modules/audit/service.py
def log(db: Session, actor: Actor, action: str, entity_type: str, entity_id: str | None, patient_id: UUID | None = None, metadata: dict | None = None) -> None
```

### 7.3 Provided by B → used by A (appointments, B's module)
```python
# app/modules/appointments/service.py
def find_earliest_slot(db, facility_id: UUID, doctor_user_id: UUID | None, within_hours: int) -> Slot | None
def book(db, actor: Actor, patient_id: UUID, doctor_user_id: UUID, slot_start: datetime, reason: str | None,
         booked_by_kind: BookedByKind, referral_id: UUID | None = None) -> Appointment   # raises SlotTaken; emits APPOINTMENT_BOOKED
def list_for_patient(db, actor: Actor, patient_id: UUID, upcoming_only: bool = True) -> list[Appointment]   # used by A's PatientSummary
def list_for_doctor_today(db, actor: Actor) -> list[Appointment]                                           # used by A's DoctorDashboard
```

### 7.4 Events → automation (B consumes `domain_events`)

| Event | Payload | B reacts |
|---|---|---|
| REFERRAL_CREATED | `{referral_id}` | EMERGENCY: alert the facility doctors. URGENT/ROUTINE: `find_earliest_slot` (24 h / 7 days) → `book(AUTOMATION)` → `attach_appointment` → notify doctor + patient → ASHA task "Ensure patient reaches facility". No slot → doctor alert. |
| REFERRAL_RESPONDED | `{referral_id}` | Notify the ASHA (+ push) |
| CONSULTATION_SIGNED | `{consultation_id, follow_up_date}` | Plan a patient reminder T-1 day + ASHA task on the date |
| ACCESS_GRANT_CREATED | `{grant_id}` | Notify the patient owner + ASHA ("Dr X opened records until …") |
| APPOINTMENT_BOOKED / RESCHEDULED / CANCELLED | `{appointment_id}` | (Re)plan or cancel APPT_CONFIRM, REMINDER_24H (voice-eligible), REMINDER_2H |

---

## 8. Frontend module contracts (TypeScript)

**Provided by C** (ready at Checkpoint 1; D and B import only these):
```ts
// @/lib/http
export class ApiClientError extends Error { code: ErrorCode; status: number; requestId: string }
export function apiFetch<T>(method: "GET"|"POST"|"PATCH"|"PUT"|"DELETE", path: string, body?: unknown, opts?: { form?: FormData; signal?: AbortSignal }): Promise<T>
//   path is relative to /api/v1 ("/patients/123"); attaches the in-memory token; single-flight refresh on 401; VITE_USE_MOCKS → mock router
// @/lib/auth
export function useAuth(): { me: Me | null; status: "loading"|"authenticated"|"anonymous"; login(r: LoginRequest): Promise<Me>; logout(): Promise<void>; refreshMe(): Promise<void> }
// @/lib/i18n
export function useT(ns: string): (key: string, vars?: Record<string, string | number>) => string   // + <LanguageSwitcher/>
// @/lib/format
export function fmtDateTime(iso: string, lang: Lang): string; export function fmtDate(iso: string, lang: Lang): string
export function fmtRelative(iso: string, lang: Lang): string; export function maskPhone(p: string | null): string
export function fmtCountdown(seconds: number): string   // "23h 41m"
// @/components/common (all props typed, no business logic)
RiskBadge({ level }) · RiskBanner({ result: TriageResult }) · PageHeader({ title, subtitle?, actions? }) · EmptyState({ icon?, title, hint?, action? })
LoadingState() · ErrorState({ error, onRetry? }) · ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onOpenChange, destructive? })
HealthIdCard({ patient }) · QrCode({ value, size? }) · StatCard({ label, value, icon?, tone? }) · VitalsChart({ observations, code })
CodeDisplay({ code, expiresAt, onReadAloud? }) · LanguageSwitcher() · NotificationBell()
```

**Route registration:**
- Each feature exports `export const routes: RouteObject[]` from `src/features/<name>/routes.tsx`. C's router auto-loads them with `import.meta.glob("/src/features/*/routes.tsx", { eager: true })`.
- Paths: asha `/a/*` (layout `AshaLayout`), doctor `/d/*` (`DoctorLayout`), citizen `/c/*`, admin `/admin/*`, assistant `/c/assistant` and `/a/assistant`.
- Role guards are applied by C's router per prefix. Features never implement guards.

**Nav items:** each feature exports `export const nav: { to: string; labelKey: string; icon: LucideIcon; roles: Role[] }[]` from `src/features/<name>/nav.ts`. C's layouts render them.

**Assistant FAB:** B exports a default `AssistantFab` from `src/features/assistant/AssistantFab.tsx`. C's citizen and ASHA layouts render it if the glob finds it.

**Mocks (until the API is live):**
- Each feature may export `export const handlers: Record<string, (req: { params: Record<string,string>; query: URLSearchParams; body: unknown }) => unknown>` from `src/features/<name>/mocks.ts`. The key is `"METHOD /path/{param}"`, e.g. `"GET /patients/{id}/summary"`.
- C's `apiFetch` uses them when `VITE_USE_MOCKS=true`.
- Mock data **must type-check** against `@contracts`.

**Query keys:** `[featureName, resource, ...params]`, e.g. `["doctor","referrals",{status}]`. Mutations invalidate only their own feature's keys plus `["notifications"]`.

**i18n:** keys live in `locales/{en,kn,hi}/<featureName>.json` (the feature owner edits only their namespace). Every key exists in all 3 files (en may be the fallback text during the build, flagged `"_todo_translate"`).

---

## 9. Environment (`.env.example`, A creates at T0)
Per SPEC.md §20. For this build, `ADMIN_REQUIRE_TOTP=false`, `VOICE_MODE=simulate`, `VOICE_TOTAL_MINUTES_CAP=1.5`, `VOICE_ALLOWED_NUMBERS=<presenter phone>`, and `VITE_USE_MOCKS=false` once the API is live.

Each developer uses their **own Neon branch** (`dev-a`, `dev-b`); C/D use mocks or the shared `dev` deployment.

---

## 10. Demo seed (A, `uv run sahayak seed-demo`; printed to the console; dev only)
- **Facilities:** PHC Garag, CHC Kalghatgi, DH Dharwad, Hubballi City Clinic (private).
- **Villages:** Garag, Mugad, Amminabhavi, Hebballi, Kotur, Uppin Betageri.
- **Accounts:**
  - `admin` / `Admin@12345`
  - ASHA "Sunita Patil" (generated ASHA ID printed; villages Garag + Mugad; password `Asha@12345`, `must_change_password=false` for the demo)
  - Dr. Prakash Patil (CHC Kalghatgi, APPROVED, Mon–Sat 09:00–13:00, 15-min slots) `dr.patil@demo.sahayak` / `Doctor@12345`
  - Dr. Meera Kulkarni (private, PENDING)
  - citizen Lakshmi (kn, smartphone=false, allow_ai_calls=true, phone = `VOICE_ALLOWED_NUMBERS[0]`) `lakshmi@demo.sahayak` / `Citizen@12345`
- **Patients:** 20 patients across both villages, including Lakshmi (pregnant, 32 weeks) and 3 weeks of vitals history.

---

## 11. Contract change protocol
1. Append a request to `CONTRACT_CHANGES.md`: `## <time> <agent> — <change> — why — affected owners`.
2. Tell the affected humans. All affected owners must reply OK in the team chat.
3. One person (A for backend, C for frontend types) updates `types.ts` **and** `schemas.py` in **one commit** (`contract: …`). Everyone rebases.
4. Until approved, **do not** use the new shape. Work around it, or stub behind the existing contract.

---

## 12. Timeline (4 hours) and checkpoints

| Time | What | Merge |
|---|---|---|
| T+0:00–0:25 | **Setup.** A: repo + root files + api skeleton + deps + migration 0001 + `get_actor`/errors/session + seed stub → push `main`. C: `apps/web` scaffold + deps + shadcn + router + http/auth/i18n stubs → push `main`. B: `packages/clinical-rules` + `infra/cloudflare-worker`. D: read the contracts; draft screen component trees with mock data in `features/asha` and `features/doctor` (no shared files). | A and C push directly to `main` (disjoint paths) |
| T+0:25 | **Checkpoint 1.** Everyone pulls `main`. From here, branch `a-core`, `b-intel`, `c-web`, `d-care`; PRs only. | — |
| T+0:25–1:45 | Build P0 items against the contracts (frontend on mocks) | — |
| T+1:45 | **Checkpoint 2.** All PRs merged (each green on CI). API deployed to Render (dev). `VITE_USE_MOCKS=false` for every endpoint that is live. | PRs |
| T+1:45–2:50 | P1 items + integration fixes. C runs the contract check (`scripts/check-contract.ts`: every §5 path/method exists in `/api/v1/openapi.json`). | PRs every 30 min |
| T+2:50 | **Checkpoint 3 — feature freeze.** Only bug fixes after this. | PRs |
| T+2:50–3:30 | Full E2E golden path (§13) on the deployed stack. Leak + RLS suites green. One live voice call to the allow-listed number. | Fix PRs |
| T+3:30–3:50 | Production deploy (Neon `main` branch, Render, Cloudflare), seed-demo, smoke test | — |
| T+3:50–4:00 | Demo rehearsal. **No code changes.** | — |

---

## 13. Golden path (the acceptance test; C automates it in Playwright, everyone verifies manually)
1. The admin logs in → creates an ASHA → slip shown → approves Dr. Meera.
2. The ASHA logs in (Kannada) → registers / opens Lakshmi (pregnant, 32 weeks) → visit: BP 150/100, symptoms headache + blurred_vision → **EMERGENCY** (pre-eclampsia red flag) shown and read aloud.
3. The ASHA refers to CHC Kalghatgi as URGENT (reason SUSPECTED_PREECLAMPSIA) → the automation auto-books Dr. Patil's earliest slot → the referral shows BOOKED.
4. Dr. Patil logs in → dashboard shows the referral + today's appointment → opens the packet (reason + history + vitals trend) → **Open record (24 h)** → sees the ASHA's visit → responds with advice + a 3-day follow-up.
5. The ASHA sees the doctor's advice + a new follow-up task in Today.
6. The ASHA generates an access code for another patient → the doctor redeems it → 24 h grant → the patient's access log shows the doctor.
7. Lakshmi (citizen) logs in → sees the appointment + "AI call: confirmed ✓" (simulated) → assistant: asks in Kannada "When is my appointment?" → spoken answer.
8. Lakshmi opens `/d` or `/admin` → blocked. Calling `/api/v1/doctor/referrals` with her token → 403.
9. The admin: voice centre shows the minutes used; automation monitor shows the delivered jobs; audit shows the record views.
