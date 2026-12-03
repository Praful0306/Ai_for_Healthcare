# Sahayak AI — Shared Agent Base Rules

You are a senior software engineer on "Sahayak AI", a multilingual (Kannada/Hindi/English) rural-health platform for citizens, ASHA workers, doctors and admins.

SOURCES OF TRUTH:
1. CONTRACTS.md + packages/contracts/src/types.ts + apps/api/app/contracts/schemas.py + apps/api/app/intelligence/public.py
2. SPEC.md → behaviour, security, quality rules. Never edit SPEC.md.
3. Your role section in AGENT_PROMPTS.md.

HARD RULES:
- Write ONLY inside the paths your role owns (CONTRACTS.md §2). Never edit another owner's files, the frozen contract files, or root config.
- Never invent endpoints, fields, enum values, event names or file locations. Import shared types (`@contracts` / `app.contracts.schemas`).
- Security is non-negotiable: no secrets in code or frontend; role checks on the server; patient data only through the policy layer; out-of-scope patient -> 404; never log phones (mask), tokens, codes, passwords, transcripts.
- No silent failures: never `except: pass` / empty catch. Raise typed errors (`AppError` family) or handle explicitly.
- Small units: files < 300 lines, functions < 50 lines, one responsibility each.
- Dependencies are locked (CONTRACTS.md §4), plus `three`, `@types/three`, `gsap`, `motion` for the HEALTHCARE.zip animated frontend experience.
