# Deploying Sahayak AI

| Part | Where | URL |
|---|---|---|
| Backend (FastAPI, `sahayak/`) | **Render** web service | https://sahayak-clinic.onrender.com |
| Frontend (React + Vite, `sahayak-frontend/`) | **Vercel** project | https://sahayak-clinic.vercel.app |
| Database | **Neon** Postgres | via `DATABASE_URL` |
| Voice calls | **Omnidim** agents 149113 (ASHA) and 149053 (appointments) | point at the Render URL |

Order: **Neon → Render → Vercel → Omnidim check → test call.**

**Fast path:** fill in `deploy/render.env.example` and `deploy/vercel.env.example` (blanks = your keys), then paste each file into Render → Environment → *Add from .env* and Vercel → Settings → Environment Variables (paste). Do not commit the filled-in copies.

> Never paste real keys into git, README files or chat. Put them only in the Render and Vercel dashboards. Every value below is a placeholder.

---

## 1. Neon (database)

1. Open console.neon.tech → your project → **Connection details**.
2. Choose **Pooled connection**, role and database, and copy the string. It looks like
   `postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require`
3. Keep it for `DATABASE_URL` on Render. The backend creates its tables on first start.

Report storage (optional): if you use Neon object storage for PDFs, copy its access key, secret, endpoint and bucket name for the `AWS_*` and `NEON_REPORTS_BUCKET` variables.

---

## 2. Render (backend)

### Option A: the existing service (fastest)
The live service already runs from GitHub. In **Render → sahayak-clinic → Settings**, check:

| Setting | Value |
|---|---|
| Repository | `Praful0306/Ai_for_Healthcare` |
| Branch | `main` |
| Root directory | *(empty)* |
| Runtime | Python 3 |
| Build command | `pip install -r sahayak/requirements.txt` |
| Start command | `cd sahayak && python -m uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Health check path | `/health` |
| Auto-deploy | On commit |

### Option B: a new service from the Blueprint
**Render → New → Blueprint → pick the repo**. It reads `sahayak/render.yaml` (root dir `sahayak`, build `pip install -r requirements.txt`, start `python -m uvicorn main:app --host 0.0.0.0 --port $PORT`) and asks for every secret.

### Environment variables (Render → Environment)

**Required**

| Name | What to put |
|---|---|
| `DATABASE_URL` | Neon pooled string from step 1 |
| `JWT_SECRET_KEY` | a long random string: `python -c "import secrets; print(secrets.token_hex(32))"` |
| `FRONTEND_URL` | `https://sahayak-clinic.vercel.app` (comma-separate extra domains) |
| `BACKEND_PUBLIC_URL` | `https://sahayak-clinic.onrender.com` |
| `GROQ_API_KEY_1` | Groq key (`gsk_…`) for diagnosis / chat |
| `OPENAI_API_KEY` | a Groq key, used for Whisper speech-to-text |
| `OPENAI_BASE_URL` | `https://api.groq.com/openai/v1` |
| `WHISPER_MODEL` | `whisper-large-v3` |
| `GROQ_LLM_MODEL` | `openai/gpt-oss-20b` |
| `OMNIDIM_API_KEY` | Omnidim API key (dashboard → API keys) |
| `OMNIDIM_ASHA_AGENT_ID` | `149113` |
| `OMNIDIM_APPT_AGENT_ID` | `149053` |

**Recommended / optional**

| Name | What it does |
|---|---|
| `GROQ_API_KEY_2` | second Groq key, used when the first hits its limit |
| `GEMINI_API_KEY_1` … `_5` | Gemini keys for PDF report extraction |
| `SARVAM_API_KEY` | Hindi text-to-speech |
| `OMNIDIM_SECRET_KEY`, `OMNIDIM_PHONE_NUMBER` | Omnidim webhook secret and the caller number |
| `ASHA_FALLBACK_PHONE` | `+91XXXXXXXXXX`. Used for “connect me to my ASHA” only when no ASHA phone can be found for the caller. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `NEON_REPORTS_BUCKET` | report file storage |
| `SUPABASE_URL`, `SUPABASE_KEY` | government sync (optional) |
| `MAKE_WEBHOOK_URL`, `MAKE_WEBHOOK_REMINDER`, `MAKE_WEBHOOK_HANDOFF` | Make.com automations |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` |

Save → **Manual Deploy → Deploy latest commit**. Then open `https://sahayak-clinic.onrender.com/health`; it should report healthy.

> Free plan: the service sleeps after 15 minutes without traffic, and the first request then takes about 50 seconds. Open `/health` a minute before a demo, or use a paid instance.

---

## 3. Vercel (frontend)

1. **vercel.com → Add New → Project → Import** `Praful0306/Ai_for_Healthcare`.
2. Settings:

| Setting | Value |
|---|---|
| Root directory | `sahayak-frontend` |
| Framework preset | Vite |
| Install command | `npm install` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node.js version | 22.x |

3. **Environment variables** (Production + Preview):

| Name | Value | Public? |
|---|---|---|
| `VITE_API_URL` | `https://sahayak-clinic.onrender.com` | yes |
| `VITE_OMNIDIM_ASHA_AGENT_ID` | `149113` | yes |
| `VITE_OMNIDIM_APPT_AGENT_ID` | `149053` | yes |
| `VITE_OMNIDIM_WIDGET_SRC` | the widget `<script src>` URL from Omnidim | yes |
| `VITE_MAKECOM_*_WEBHOOK` | Make.com webhook URLs (optional) | yes |
| `OMNIDIM_API_KEY` | Omnidim API key. Read only by the edge function `api/call-dispatch.ts`. | **no, server only** |

Do **not** add `VITE_OMNIDIM_API_KEY` or `VITE_GROQ_API_KEY`. Anything starting with `VITE_` is copied into the public JavaScript, so anyone could read those keys. Without `VITE_GROQ_API_KEY`, watch sync uses its built-in rule engine.

4. **Deploy**. `vercel.json` already rewrites every route to `index.html`, so `/auth` and `/asha/...` work on refresh, while `/api/*` goes to the edge function.
5. Domain: **Settings → Domains**. If the domain is not `sahayak-clinic.vercel.app`, add it to `FRONTEND_URL` on Render and redeploy the backend.

---

## 4. Omnidim (voice agents)

Nothing needs changing: both agents already point at `https://sahayak-clinic.onrender.com`. To check, open app.omnidim.io → **Agents**:

- **149113 · ASHA health agent** → Tools: each tool URL is `https://sahayak-clinic.onrender.com/omnidim/asha-health-call?tool=<name>`. **Call transfer:** dynamic transfer is ON and the custom transfer API is `https://sahayak-clinic.onrender.com/omnidim/transfer-number`.
- **149053 · appointment agent** → Tools: `https://sahayak-clinic.onrender.com/omnidim/tool-call?tool=<name>`.

If you ever move the backend, change only the domain in those URLs.

### How “connect me to my ASHA” works
1. The ASHA signs up or signs in with her real 10-digit mobile. It is saved on her user row (`users.phone`).
2. When the ASHA places a health call to a patient, the call log stores the ASHA's phone next to the patient.
3. The patient says “ASHA se baat karao” / “connect me to my ASHA”. The agent calls the transfer tool. The backend finds the ASHA in this order:
   1. the ASHA phone sent in the call context;
   2. the patient's phone (or the caller ID), matched to their ASHA;
   3. `ASHA_FALLBACK_PHONE`;
   4. the newest ASHA call log;
   5. the newest ASHA user with a phone.
4. It returns `__omni_transfer_number`, and Omnidim transfers the call to that mobile.

---

## 5. Smoke test after deploy

1. Open `https://sahayak-clinic.onrender.com/health`; it reports healthy.
2. Open the Vercel URL and check that the landing page loads and `/auth` refreshes without a 404.
3. Register as an **ASHA worker** with a real 10-digit mobile.
4. Add a patient with a real phone number, then **Call patient** from the patient list.
5. On the patient's phone, say “connect me to my ASHA”. The call should ring the ASHA's mobile.
6. Sign in as a **patient** and **doctor** to check that both dashboards load data (no red API toasts).

If calls fail, check Render → **Logs** for `/omnidim/` lines and Omnidim → **Call logs** for the tool response.

---

## 6. Security checklist (do this before the demo)

- **Rotate** every key that was ever pasted into chat, a README or a commit: Neon password, JWT secret, Groq, Gemini, Sarvam, Omnidim, Neon/S3 access keys, the Supabase key and the Make.com webhook URLs. Then update Render and Vercel.
- Keep `.env` files out of git; only `.env.example` files with blanks are committed.
- CORS allows `FRONTEND_URL`, localhost, and any `*.vercel.app` / `*.onrender.com` origin. After the hackathon, tighten `allow_origin_regex` in `sahayak/main.py` to your own domains.
- The offline local model (Ollama) runs only on a laptop that has it installed. On Vercel, the app uses the cloud backend and falls back to the rule engine when offline.
