export interface Env {
  ASSETS: Fetcher;
  RENDER_ORIGIN: string;
  EDGE_SECRET: string;
  JOBS_SECRET: string;
}

export const CRON_JOB_MAP: Record<string, readonly string[]> = {
  "*/30 1-15 * * *": ["process_events", "dispatch_messages"],
  "30 23 * * *": ["daily_plan"],
  "30 1 * * *": ["morning_digest"],
  "30 1-15 * * *": ["escalations", "outbreak_detection"],
  "30 21 * * *": ["purge"],
};

const encoder = new TextEncoder();

export async function computeJobSignature(
  secret: string,
  job: string,
  timestamp: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${job}|${timestamp}`)
  );
  const bytes = new Uint8Array(sigBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function buildProxyHeaders(request: Request, url: URL, env: Env): Headers {
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("X-Edge-Secret", env.EDGE_SECRET);
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) {
    headers.set("X-Forwarded-For", clientIp);
  }
  return headers;
}

export async function proxyApiRequest(request: Request, env: Env): Promise<Response> {
  if (!env.RENDER_ORIGIN) {
    return Response.json(
      {
        error: {
          code: "PROVIDER_UNAVAILABLE",
          message: "Upstream API origin is not configured.",
          details: null,
          request_id: crypto.randomUUID(),
        },
      },
      { status: 502 }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, env.RENDER_ORIGIN);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  const upstreamRequest = new Request(targetUrl.toString(), {
    method: request.method,
    headers: buildProxyHeaders(request, incomingUrl, env),
    body: hasBody ? request.body : null,
    redirect: "manual",
  });

  return fetch(upstreamRequest);
}

export async function triggerJob(
  env: Env,
  job: string,
  timestampSec?: number
): Promise<{ job: string; status: number; ok: boolean }> {
  const ts = String(timestampSec ?? Math.floor(Date.now() / 1000));
  const signature = await computeJobSignature(env.JOBS_SECRET, job, ts);
  const targetUrl = new URL(`/api/v1/internal/jobs/${encodeURIComponent(job)}`, env.RENDER_ORIGIN);

  const response = await fetch(targetUrl.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Edge-Secret": env.EDGE_SECRET,
      "X-Job-Signature": signature,
      "X-Job-Timestamp": ts,
    },
    body: JSON.stringify({ timestamp: Number(ts) }),
  });

  if (response.body) {
    await response.body.cancel();
  }

  console.log(
    JSON.stringify({
      event: "cron_job_triggered",
      job,
      status: response.status,
      ok: response.ok,
      timestamp: ts,
    })
  );

  return { job, status: response.status, ok: response.ok };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return proxyApiRequest(request, env);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const jobs = CRON_JOB_MAP[controller.cron];
    if (!jobs || jobs.length === 0) {
      console.warn(
        JSON.stringify({
          event: "cron_unmapped",
          cron: controller.cron,
        })
      );
      return;
    }

    ctx.waitUntil(
      (async () => {
        for (const job of jobs) {
          const result = await triggerJob(env, job);
          if (!result.ok) {
            console.error(
              JSON.stringify({
                event: "cron_job_failed",
                job: result.job,
                status: result.status,
              })
            );
          }
        }
      })()
    );
  },
} satisfies ExportedHandler<Env>;
