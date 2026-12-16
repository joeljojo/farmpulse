// GET /api/weather?cell=: the cached bundle, 400 for a bad cell, 503 when weather is unavailable, and (FP-2.4 "Done
// when") a friendly 429 once a visitor goes over 60 requests an hour.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RateState, RateStore } from "@/lib/firebase/rate-limit";
import { UpstreamError } from "@/lib/integrations/http";

const HOUR = 60 * 60 * 1000;
const { getWeather, clock, store } = vi.hoisted(() => {
  const docs = new Map<string, RateState>();
  return {
    getWeather: vi.fn(),
    clock: { now: new Date("2026-12-16T09:00:00Z") },
    store: {
      docs,
      transact: async (id: string, _expireAt: Date, update: (prev: RateState | null) => { next: RateState; result: unknown }) => {
        const { next, result } = update(docs.get(id) ?? null);
        docs.set(id, next);
        return result;
      },
    },
  };
});
vi.mock("@/lib/weather/get-weather", () => ({ getWeather, WEATHER_MAX_AGE_MS: 3 * 60 * 60 * 1000 }));
vi.mock("@/lib/firebase/rate-limit", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/firebase/rate-limit")>();
  return {
    ...real,
    checkRateLimit: (name: "weather" | "ask", ip: string) =>
      real.checkRateLimit(name, ip, { store: store as RateStore, secret: "test-secret", now: clock.now }),
  };
});
const { GET } = await import("@/app/api/weather/route");

const call = (query: string, ip = "203.0.113.7") =>
  GET(new NextRequest(`http://localhost/api/weather?${query}`, { headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } }));

beforeEach(() => {
  getWeather.mockReset();
  getWeather.mockResolvedValue({ bundle: { cellId: "-0.9_36.8" }, ageMs: 2 * HOUR, source: "cache" });
  store.docs.clear();
  clock.now = new Date("2026-12-16T09:00:00Z");
  vi.restoreAllMocks();
});

describe("GET /api/weather", () => {
  it("returns the bundle and lets the CDN keep it for the rest of its 3 hours", async () => {
    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cellId: "-0.9_36.8" });
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=3600");
    expect(getWeather).toHaveBeenCalledWith("-0.9_36.8");
  });

  it("lets the CDN keep a stale copy for one minute only (FP-2.5)", async () => {
    getWeather.mockResolvedValue({ bundle: { cellId: "-0.9_36.8" }, ageMs: 5 * HOUR, source: "stale" });
    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=60");
  });

  it("rejects a cell that is not a grid cell id, without counting it", async () => {
    for (const q of ["cell=-0.93_36.81", "cell=", ""]) expect((await call(q)).status).toBe(400);
    expect(getWeather).not.toHaveBeenCalled();
    expect(store.docs.size).toBe(0);
  });

  it("answers 503 when Open-Meteo fails and nothing is cached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    getWeather.mockRejectedValue(new UpstreamError("api.open-meteo.com answered 503", 503, true));
    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Weather is unavailable right now" });
    expect(log).toHaveBeenCalledWith("GET /api/weather failed", "api.open-meteo.com answered 503");
  });

  it("returns 429 with a friendly message after 60 requests in an hour", async () => {
    for (let i = 0; i < 60; i++) expect((await call("cell=-0.9_36.8")).status).toBe(200);

    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "Please try again in a minute.", retryAfterSeconds: 60 });
    expect(getWeather).toHaveBeenCalledTimes(60);

    // Another visitor is not affected.
    expect((await call("cell=-0.9_36.8", "198.51.100.4")).status).toBe(200);

    // One token comes back each minute.
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect((await call("cell=-0.9_36.8")).status).toBe(200);
    expect((await call("cell=-0.9_36.8")).status).toBe(429);
  });

  it("never stores the IP address", async () => {
    await call("cell=-0.9_36.8");
    const [id] = [...store.docs.keys()];
    expect(id).toMatch(/^2026-12-16_[0-9a-f]{64}$/);
    expect(JSON.stringify([...store.docs])).not.toContain("203.0.113.7");
  });
});
