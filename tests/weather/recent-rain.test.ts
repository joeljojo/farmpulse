// ADR 0009: this season's rain so far, from Open-Meteo's last 92 days, cached per cell for 12 h.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { recentRain, recentRainUrl } from "@/lib/integrations/open-meteo";
import type { RecentRainDays } from "@/lib/schemas/weather";
import { getRecentRain, type RecentRainDeps } from "@/lib/weather/recent-rain";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/recent-rain-gatundu-north.json"),
  "utf8",
);
const CELL = { lat: -0.9, lon: 36.8 };
const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-16T08:00:00Z");
const DATA: RecentRainDays = { days: [{ date: "2026-12-16", rainMm: 0.5 }] };

describe("recentRain adapter", () => {
  it("asks for 92 past days of daily rain, Nairobi time", () => {
    const p = Object.fromEntries(new URL(recentRainUrl(CELL, "https://api.open-meteo.com")).searchParams);
    expect(p).toEqual({
      latitude: "-0.9",
      longitude: "36.8",
      daily: "precipitation_sum",
      past_days: "92",
      forecast_days: "1",
      timezone: "Africa/Nairobi",
    });
  });

  it("maps the recorded response", async () => {
    const r = await recentRain(CELL, { fetchImpl: async () => new Response(FIXTURE) });
    expect(r.days).toHaveLength(93);
    expect(r.days[0]).toEqual({ date: "2026-09-15", rainMm: 1.9 });
    expect(r.days.at(-1)).toEqual({ date: "2026-12-16", rainMm: 0.5 });
  });

  it("only asks about grid cells", async () => {
    await expect(recentRain({ lat: -0.93, lon: 36.8 })).rejects.toThrow(RangeError);
  });
});

describe("getRecentRain", () => {
  const deps = (over: Partial<RecentRainDeps> = {}): Partial<RecentRainDeps> => ({
    read: vi.fn(async () => null),
    write: vi.fn(async () => {}),
    fetchRecent: vi.fn(async () => DATA),
    now: () => NOW,
    ...over,
  });
  const cached = (ageMs: number) => async () => ({ data: DATA, fetchedAt: new Date(NOW.getTime() - ageMs), ageMs });

  it("serves a copy under 12 h old without fetching", async () => {
    const d = deps({ read: cached(11 * HOUR) });
    expect(await getRecentRain("-0.9_36.8", d)).toEqual(DATA);
    expect(d.fetchRecent).not.toHaveBeenCalled();
  });

  it("fetches and stores when the copy is older", async () => {
    const d = deps({ read: cached(13 * HOUR) });
    expect(await getRecentRain("-0.9_36.8", d)).toEqual(DATA);
    expect(d.fetchRecent).toHaveBeenCalledWith(CELL);
    expect(d.write).toHaveBeenCalledWith("-0.9_36.8", DATA, NOW);
  });

  it("falls back to a copy up to 6 days old when Open-Meteo fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const failing = vi.fn(async () => Promise.reject(new Error("down")));
    expect(await getRecentRain("-0.9_36.8", deps({ read: cached(5 * 24 * HOUR), fetchRecent: failing }))).toEqual(DATA);
  });

  it("returns null, never throws, when there is nothing usable", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => Promise.reject(new Error("down")));
    expect(await getRecentRain("-0.9_36.8", deps({ read: cached(7 * 24 * HOUR), fetchRecent: failing }))).toBeNull();
    expect(await getRecentRain("-0.9_36.8", deps({ fetchRecent: failing }))).toBeNull();
    expect(await getRecentRain("not-a-cell", deps())).toBeNull();
    expect(error).toHaveBeenCalled();
  });

  it("survives Firestore errors", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const d = deps({ read: vi.fn(async () => Promise.reject(new Error("no db"))), write: vi.fn(async () => Promise.reject(new Error("no db"))) });
    expect(await getRecentRain("-0.9_36.8", d)).toEqual(DATA);
  });
});
