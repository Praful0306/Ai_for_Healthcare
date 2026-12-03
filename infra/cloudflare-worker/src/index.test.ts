import { describe, expect, it, vi } from "vitest";
import worker, { computeJobSignature, CRON_JOB_MAP, type Env } from "./index";

function createMockEnv(overrides?: Partial<Env>): Env {
  return {
    ASSETS: {
      fetch: vi.fn(async () => new Response("<html>SPA</html>", { status: 200 })),
    } as unknown as Fetcher,
    RENDER_ORIGIN: "https://sahayak-api.onrender.com",
    EDGE_SECRET: "test-edge-secret",
    JOBS_SECRET: "test-jobs-secret",
    ...overrides,
  };
}

describe("cloudflare-worker", () => {
  it("computes deterministic HMAC-SHA256 hex signature over job|timestamp", async () => {
    const sig1 = await computeJobSignature("secret-key", "daily_plan", "1700000000");
    const sig2 = await computeJobSignature("secret-key", "daily_plan", "1700000000");
    const sig3 = await computeJobSignature("secret-key", "purge", "1700000000");

    expect(sig1).toMatch(/^[0-9a-f]{64}$/);
    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sig3);
  });

  it("proxies /api/* requests to RENDER_ORIGIN with X-Edge-Secret and X-Forwarded-*", async () => {
    const env = createMockEnv();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));

    const req = new Request("https://sahayak.workers.dev/api/v1/health?x=1", {
      method: "GET",
      headers: { "CF-Connecting-IP": "1.2.3.4" },
    });

    const res = await worker.fetch(req, env);
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const calledReq = fetchSpy.mock.calls[0]?.[0] as Request;
    expect(calledReq.url).toBe("https://sahayak-api.onrender.com/api/v1/health?x=1");
    expect(calledReq.headers.get("X-Edge-Secret")).toBe("test-edge-secret");
    expect(calledReq.headers.get("X-Forwarded-Host")).toBe("sahayak.workers.dev");
    expect(calledReq.headers.get("X-Forwarded-Proto")).toBe("https");
    expect(calledReq.headers.get("X-Forwarded-For")).toBe("1.2.3.4");

    fetchSpy.mockRestore();
  });

  it("serves static assets via env.ASSETS for non-API paths", async () => {
    const env = createMockEnv();
    const req = new Request("https://sahayak.workers.dev/c/home");
    const res = await worker.fetch(req, env);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<html>SPA</html>");
  });

  it("maps all 5 SPEC §11.5 cron schedules and dispatches signed internal job POSTs", async () => {
    expect(Object.keys(CRON_JOB_MAP)).toHaveLength(5);

    const env = createMockEnv();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ processed: 1 }), { status: 200 }));

    const waitUntilPromises: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => {
        waitUntilPromises.push(p);
      },
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext;

    await worker.scheduled(
      { cron: "*/30 1-15 * * *", scheduledTime: Date.now(), noRetry: () => {} },
      env,
      ctx
    );
    await Promise.all(waitUntilPromises);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const urls = fetchSpy.mock.calls.map((c) => c[0] as string);
    expect(urls).toEqual([
      "https://sahayak-api.onrender.com/api/v1/internal/jobs/process_events",
      "https://sahayak-api.onrender.com/api/v1/internal/jobs/dispatch_messages",
    ]);

    const firstInit = fetchSpy.mock.calls[0]?.[1] as RequestInit;
    const headers = firstInit.headers as Record<string, string>;
    expect(headers["X-Edge-Secret"]).toBe("test-edge-secret");
    expect(headers["X-Job-Signature"]).toMatch(/^[0-9a-f]{64}$/);
    expect(headers["X-Job-Timestamp"]).toMatch(/^\d+$/);

    fetchSpy.mockRestore();
  });
});
