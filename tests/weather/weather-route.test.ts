// GET /api/weather?cell= answers with the cached bundle, 400 for a bad cell and 503 when weather is unavailable.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/integrations/http";

const HOUR = 60 * 60 * 1000;
const { getWeather } = vi.hoisted(() => ({ getWeather: vi.fn() }));
vi.mock("@/lib/weather/get-weather", () => ({ getWeather, WEATHER_MAX_AGE_MS: 3 * 60 * 60 * 1000 }));
const { GET } = await import("@/app/api/weather/route");

const call = (query: string) => GET(new NextRequest(`http://localhost/api/weather?${query}`));

beforeEach(() => {
  getWeather.mockReset();
  vi.restoreAllMocks();
});

describe("GET /api/weather", () => {
  it("returns the bundle and lets the CDN keep it for the rest of its 3 hours", async () => {
    getWeather.mockResolvedValue({ bundle: { cellId: "-0.9_36.8" }, ageMs: 2 * HOUR, source: "cache" });
    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cellId: "-0.9_36.8" });
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=3600");
    expect(getWeather).toHaveBeenCalledWith("-0.9_36.8");
  });

  it("rejects a cell that is not a grid cell id", async () => {
    for (const q of ["cell=-0.93_36.81", "cell=", ""]) expect((await call(q)).status).toBe(400);
    expect(getWeather).not.toHaveBeenCalled();
  });

  it("answers 503 when Open-Meteo fails and nothing is cached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    getWeather.mockRejectedValue(new UpstreamError("api.open-meteo.com answered 503", 503, true));
    const res = await call("cell=-0.9_36.8");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Weather is unavailable right now" });
    expect(log).toHaveBeenCalledWith("GET /api/weather failed", "api.open-meteo.com answered 503");
  });
});
