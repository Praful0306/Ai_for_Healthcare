import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface ExpectedEndpoint {
  id: string;
  method: "get" | "post" | "patch" | "put" | "delete";
  path: string;
}

const EXPECTED_ENDPOINTS: ExpectedEndpoint[] = [
  // Owner A (§5.1)
  { id: "A1", method: "get", path: "/health" },
  { id: "A2", method: "post", path: "/auth/register" },
  { id: "A3", method: "post", path: "/auth/login" },
  { id: "A4", method: "post", path: "/auth/refresh" },
  { id: "A5", method: "post", path: "/auth/logout" },
  { id: "A6", method: "post", path: "/auth/change-password" },
  { id: "A7", method: "get", path: "/auth/me" },
  { id: "A8", method: "get", path: "/users/username-available" },
  { id: "A9", method: "post", path: "/onboarding/citizen" },
  { id: "A10", method: "patch", path: "/me/preferences" },
  { id: "A11", method: "get", path: "/facilities" },
  { id: "A12", method: "get", path: "/villages" },
  { id: "A13a", method: "get", path: "/doctor/application" },
  { id: "A13b", method: "post", path: "/doctor/application" },
  { id: "A14", method: "get", path: "/admin/overview" },
  { id: "A15", method: "get", path: "/admin/doctors" },
  { id: "A16a", method: "post", path: "/admin/doctors/{user_id}/approve" },
  { id: "A16b", method: "post", path: "/admin/doctors/{user_id}/reject" },
  { id: "A16c", method: "post", path: "/admin/doctors/{user_id}/suspend" },
  { id: "A17", method: "get", path: "/admin/ashas" },
  { id: "A18", method: "post", path: "/admin/ashas" },
  { id: "A19", method: "post", path: "/admin/users/{user_id}/reset-password" },
  { id: "A20", method: "get", path: "/admin/slips/{slip_id}.pdf" },
  { id: "A21", method: "get", path: "/admin/audit" },
  { id: "A22", method: "get", path: "/me/patients" },
  { id: "A24", method: "get", path: "/asha/patients" },
  { id: "A25", method: "post", path: "/patients" },
  { id: "A26a", method: "get", path: "/patients/{id}" },
  { id: "A26b", method: "patch", path: "/patients/{id}" },
  { id: "A27", method: "get", path: "/patients/{id}/summary" },
  { id: "A28a", method: "get", path: "/patients/{id}/observations" },
  { id: "A28b", method: "post", path: "/patients/{id}/observations" },
  { id: "A29", method: "post", path: "/encounters" },
  { id: "A30", method: "get", path: "/patients/{id}/encounters" },
  { id: "A31", method: "get", path: "/asha/today" },
  { id: "A32", method: "post", path: "/access-codes" },
  { id: "A33", method: "get", path: "/patients/{id}/access-codes" },
  { id: "A34", method: "post", path: "/access-codes/{id}/revoke" },
  { id: "A35", method: "post", path: "/doctor/access/redeem" },
  { id: "A36", method: "get", path: "/doctor/grants" },
  { id: "A37", method: "post", path: "/patients/{id}/grants/{grant_id}/revoke" },
  { id: "A38", method: "get", path: "/patients/{id}/access-log" },
  { id: "A40", method: "post", path: "/referrals" },
  { id: "A41", method: "get", path: "/asha/referrals" },
  { id: "A42", method: "get", path: "/doctor/referrals" },
  { id: "A43a", method: "get", path: "/referrals/{id}" },
  { id: "A43b", method: "get", path: "/referrals/{id}/packet" },
  { id: "A44", method: "post", path: "/referrals/{id}/acknowledge" },
  { id: "A45", method: "post", path: "/referrals/{id}/open-record" },
  { id: "A46", method: "post", path: "/referrals/{id}/respond" },
  { id: "A47", method: "post", path: "/referrals/{id}/close" },
  { id: "A48", method: "get", path: "/doctor/dashboard" },
  { id: "A49", method: "get", path: "/doctor/review-queue" },
  { id: "A50", method: "post", path: "/triage/{id}/review" },
  { id: "A51", method: "post", path: "/consultations" },
  { id: "A52", method: "get", path: "/patients/{id}/consultations" },
  { id: "A53a", method: "get", path: "/tasks" },
  { id: "A53b", method: "patch", path: "/tasks/{id}" },
  { id: "A54", method: "post", path: "/tasks" },
  { id: "A55a", method: "get", path: "/notifications" },
  { id: "A55b", method: "post", path: "/notifications/{id}/read" },
  { id: "A55c", method: "post", path: "/notifications/read-all" },
  { id: "A56", method: "get", path: "/doctor/ashas" },

  // Owner B (§5.2)
  { id: "B1", method: "get", path: "/meta" },
  { id: "B2", method: "post", path: "/triage/assess" },
  { id: "B3", method: "get", path: "/doctors" },
  { id: "B4", method: "get", path: "/doctors/{user_id}/slots" },
  { id: "B5", method: "post", path: "/appointments" },
  { id: "B6", method: "get", path: "/me/appointments" },
  { id: "B7", method: "get", path: "/doctor/appointments" },
  { id: "B8", method: "post", path: "/appointments/{id}/cancel" },
  { id: "B9", method: "post", path: "/appointments/{id}/reschedule" },
  { id: "B10", method: "patch", path: "/appointments/{id}" },
  { id: "B11a", method: "get", path: "/doctor/availability" },
  { id: "B11b", method: "put", path: "/doctor/availability" },
  { id: "B13", method: "post", path: "/voice/tools/{tool}" },
  { id: "B14", method: "post", path: "/voice/webhook/{path_secret}" },
  { id: "B15a", method: "get", path: "/admin/voice/summary" },
  { id: "B15b", method: "get", path: "/admin/voice/calls" },
  { id: "B16", method: "patch", path: "/admin/voice/budget" },
  { id: "B17", method: "post", path: "/admin/voice/test-call" },
  { id: "B18a", method: "get", path: "/admin/automation/jobs" },
  { id: "B18b", method: "post", path: "/admin/automation/jobs/{id}/retry" },
  { id: "B18c", method: "post", path: "/admin/automation/jobs/{id}/cancel" },
  { id: "B19", method: "post", path: "/internal/jobs/{job}" },
  { id: "B20", method: "post", path: "/assistant/turn" },
  { id: "B21", method: "post", path: "/assistant/confirm/{action_id}" },
  { id: "B22", method: "get", path: "/assistant/audio/{file_id}" },
  { id: "B23a", method: "get", path: "/push/vapid-public-key" },
  { id: "B23b", method: "post", path: "/push/subscribe" },
];

function normalizeOpenApiPath(raw: string): string {
  const withoutPrefix = raw.startsWith("/api/v1") ? raw.slice("/api/v1".length) : raw;
  return withoutPrefix.replace(/\{[^}]+\}/g, "{param}");
}

function readEdgeSecret(): string {
  if (process.env.EDGE_SECRET) return process.env.EDGE_SECRET;
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const envFile = path.resolve(__dirname, "../../../.env");
  if (fs.existsSync(envFile)) {
    const match = fs.readFileSync(envFile, "utf8").match(/^EDGE_SECRET=(.+)$/m);
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

async function main() {
  const targetUrl =
    process.argv[2] ??
    process.env.OPENAPI_URL ??
    "http://127.0.0.1:8000/api/v1/openapi.json";
  const edgeSecret = readEdgeSecret();

  const headers: Record<string, string> = {};
  if (edgeSecret) headers["X-Edge-Secret"] = edgeSecret;

  const res = await fetch(targetUrl, { headers });
  if (!res.ok) {
    console.error(`Failed to fetch OpenAPI spec from ${targetUrl}: ${res.status} ${res.statusText}`);
    process.exit(1);
  }

  const spec = (await res.json()) as {
    paths?: Record<string, Record<string, unknown>>;
  };

  const available = new Map<string, Set<string>>();
  for (const [rawPath, methodsObj] of Object.entries(spec.paths ?? {})) {
    const norm = normalizeOpenApiPath(rawPath);
    const set = available.get(norm) ?? new Set<string>();
    for (const m of Object.keys(methodsObj)) {
      set.add(m.toLowerCase());
    }
    available.set(norm, set);
  }

  const missing: ExpectedEndpoint[] = [];
  for (const ep of EXPECTED_ENDPOINTS) {
    const normExpected = normalizeOpenApiPath(ep.path);
    const methods = available.get(normExpected);
    if (!methods || !methods.has(ep.method)) {
      missing.push(ep);
    }
  }

  if (missing.length > 0) {
    console.error(`Contract check FAILED (${missing.length} missing endpoints):`);
    for (const ep of missing) {
      console.error(`  - [${ep.id}] ${ep.method.toUpperCase()} ${ep.path}`);
    }
    process.exit(1);
  }

  console.log(`Contract check PASSED: all ${EXPECTED_ENDPOINTS.length} endpoints verified in ${targetUrl}`);
}

void main();
