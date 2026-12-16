// GET /api/cron/area-map: only Vercel Cron (Bearer CRON_SECRET) can start the job; the run is returned and logged.
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { runAreaMapJob } = vi.hoisted(() => ({ runAreaMapJob: vi.fn() }));
vi.mock("@/lib/map/area-map", () => ({ runAreaMapJob }));

const { GET } = await import("@/app/api/cron/area-map/route");
const request = (auth?: string) =>
  new NextRequest("http://localhost/api/cron/area-map", { headers: auth ? { authorization: auth } : {} });

afterEach(() => {
  vi.unstubAllEnvs();
  runAreaMapJob.mockReset();
});

describe("GET /api/cron/area-map", () => {
  it("refuses a call without the secret, and never runs the job", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("Bearer nope"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(request("Bearer "))).status).toBe(401);
    expect(runAreaMapJob).not.toHaveBeenCalled();
  });

  it("runs the job for Vercel Cron and says how it went", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const run = { job: "area-map", ok: true, startedAt: "2026-12-16T03:00:00.000Z", durationMs: 900, detail: "47 of 47 counties" };
    runAreaMapJob.mockResolvedValueOnce(run).mockResolvedValueOnce({ ...run, ok: false, detail: "Open-Meteo 503" });
    const ok = await GET(request("Bearer s3cret"));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual(run);
    expect((await GET(request("Bearer s3cret"))).status).toBe(502);
  });
});
