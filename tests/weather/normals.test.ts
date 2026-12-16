// FP-2.3 "Done when": a fixture produces sensible curves; the second call is a cache hit.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { findOnset, longestDrySpell, percentile, type RainDay } from "@/lib/advice/season";
import { archive, archiveUrl, type Archive } from "@/lib/integrations/open-meteo";
import { normalsSchema, type Normals } from "@/lib/schemas/normals";
import { computeNormals, getNormals, type NormalsDeps } from "@/lib/weather/normals";

// Recorded 2026-12-16 for the Gatundu North cell (-0.9, 36.8) with the adapter's own URL.
const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/archive-gatundu-north-1991-2020.json"),
  "utf8",
);
const CELL = { lat: -0.9, lon: 36.8 };
const CELL_ID = "-0.9_36.8";
const loadArchive = () => archive(CELL, { fetchImpl: async () => new Response(FIXTURE) });

/** A synthetic series starting 2001-01-01: rain[i] mm on day i. */
const series = (rain: (number | null)[]): RainDay[] =>
  rain.map((rainMm, i) => ({ date: new Date(Date.UTC(2001, 0, 1 + i)).toISOString().slice(0, 10), rainMm }));

describe("season arithmetic", () => {
  it("finds the longest dry spell; unknown days break it", () => {
    expect(longestDrySpell(series([5, 0, 0, 0.9, 1, 0, 0]))).toBe(3);
    expect(longestDrySpell(series([0, 0, null, 0, 0]))).toBe(2);
  });

  it("finds onset: 20 mm over 3 days with no 10-day dry spell in the next 30 days", () => {
    const wet = (n: number) => Array<number>(n).fill(2); // rainy, but never 20 mm in 3 days
    // Day 5 starts 8+8+8 = 24 mm, then steady rain.
    expect(findOnset(series([...wet(5), 8, 8, 8, ...wet(40)]), 0, 30)).toBe(5);
    // A false start: 24 mm on days 5–7, then 12 dry days. The real start is day 24 (2 + 10 + 10 = 22 mm).
    const falseStart = [...wet(5), 8, 8, 8, ...Array(12).fill(0), ...wet(5), 10, 10, 10, ...wet(40)];
    expect(findOnset(series(falseStart), 0, 40)).toBe(24);
    // 19.9 mm is not enough; nothing in range.
    expect(findOnset(series([...wet(5), 6.6, 6.6, 6.7, ...wet(40)]), 0, 30)).toBeNull();
    // Missing data in the window does not count.
    expect(findOnset(series([...wet(5), 15, null, 15, ...wet(40)]), 0, 6)).toBeNull();
  });

  it("interpolates percentiles", () => {
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([10], 0.75)).toBe(10);
  });
});

describe("Open-Meteo archive adapter", () => {
  it("asks for 30 years of daily rain and daily soil means (ADR 0001 D1)", () => {
    const p = Object.fromEntries(new URL(archiveUrl(CELL)).searchParams);
    expect(p).toMatchObject({
      latitude: "-0.9",
      longitude: "36.8",
      start_date: "1991-01-01",
      end_date: "2020-12-31",
      daily: "precipitation_sum,soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean",
      timezone: "Africa/Nairobi",
    });
  });

  it("maps the fixture to 10,958 days with weighted 0–28 cm soil moisture", async () => {
    const raw = JSON.parse(FIXTURE);
    const { days, gridPoint } = await loadArchive();
    expect(days).toHaveLength(10_958);
    expect(gridPoint).toEqual({ lat: raw.latitude, lon: raw.longitude, elevationM: raw.elevation });
    expect(days[100]).toEqual({
      date: raw.daily.time[100],
      rainMm: raw.daily.precipitation_sum[100],
      soilMoisture0to28: Number(
        ((raw.daily.soil_moisture_0_to_7cm_mean[100] * 7 + raw.daily.soil_moisture_7_to_28cm_mean[100] * 21) / 28).toFixed(3),
      ),
    });
  });
});

describe("normals from the Gatundu North fixture", async () => {
  const normals = computeNormals(CELL_ID, await loadArchive(), new Date("2026-12-16T09:00:00Z"));

  it("is a valid, small normals document", () => {
    expect(normalsSchema.parse(normals)).toEqual(normals);
    expect(normals.period).toEqual({ start: "1991-01-01", end: "2020-12-31", years: 30 });
    expect(JSON.stringify(normals).length).toBeLessThan(20_000);
  });

  it.each(["long", "short"] as const)("%s rains: cumulative curves rise and keep p25 ≤ p50 ≤ p75", (key) => {
    const { cumulativeRainMm: c, lengthDays } = normals.seasons[key];
    expect(lengthDays).toBe(92);
    for (const curve of [c.p25, c.p50, c.p75]) {
      expect(curve).toHaveLength(92);
      expect(curve[0]).toBeGreaterThanOrEqual(0);
      curve.forEach((v, i) => i > 0 && expect(v).toBeGreaterThanOrEqual(curve[i - 1]));
    }
    c.p50.forEach((v, i) => {
      expect(c.p25[i]).toBeLessThanOrEqual(v);
      expect(v).toBeLessThanOrEqual(c.p75[i]);
    });
    // A typical season in the central highlands brings a few hundred millimetres.
    expect(c.p50.at(-1)).toBeGreaterThan(150);
    expect(c.p50.at(-1)).toBeLessThan(800);
  });

  it("puts the usual onset in March–April (long rains) and October–November (short rains)", () => {
    const { long, short } = normals.seasons;
    expect(long.onset.byYear).toHaveLength(30);
    expect(long.onset.day!.p50).toBeLessThan(45); // before mid-April
    expect(short.onset.day!.p50).toBeLessThan(45); // before mid-November
    for (const { date } of long.onset.byYear) if (date) expect(date.slice(5, 7)).toMatch(/0[345]/);
    for (const { date } of short.onset.byYear) if (date) expect(date.slice(5, 7)).toMatch(/1[012]/);
    expect(long.longestDrySpellDays.p50).toBeGreaterThan(0);
  });

  it("has the two rainy peaks in rainy days per month (April–May and November)", () => {
    const mean = normals.rainyDaysPerMonth.map((m) => m.mean);
    const [jan, feb, , apr, , , , aug, , , nov] = mean;
    expect(apr).toBeGreaterThan(Math.max(jan, feb, aug));
    expect(nov).toBeGreaterThan(Math.max(jan, feb, aug));
    for (const m of normals.rainyDaysPerMonth) {
      expect(m.p25).toBeLessThanOrEqual(m.p50);
      expect(m.p50).toBeLessThanOrEqual(m.p75);
      expect(m.mean).toBeLessThanOrEqual(31);
    }
  });

  it("orders the soil tercile limits inside the observed range", () => {
    const s = normals.soilMoisture0to28;
    expect(s.min).toBeLessThan(s.p33);
    expect(s.p33).toBeLessThan(s.p67);
    expect(s.p67).toBeLessThan(s.max);
    expect(s.max).toBeLessThan(0.7);
  });

  it("rejects an archive with a gap in its dates", async () => {
    const a = await loadArchive();
    const gappy: Archive = { ...a, days: [...a.days.slice(0, 100), ...a.days.slice(101)] };
    expect(() => computeNormals(CELL_ID, gappy, new Date())).toThrow(/not contiguous/);
  });
});

describe("getNormals (cache)", () => {
  const fakeDeps = () => {
    const store = new Map<string, Normals>();
    return {
      store,
      deps: {
        read: vi.fn(async (id: string) => store.get(id) ?? null),
        write: vi.fn(async (id: string, n: Normals) => void store.set(id, n)),
        fetchArchive: vi.fn(loadArchive),
        now: () => new Date("2026-12-16T09:00:00Z"),
      } satisfies NormalsDeps,
    };
  };

  it("computes once, then the second call is a cache hit", async () => {
    const { deps, store } = fakeDeps();
    const first = await getNormals(CELL_ID, deps);
    const second = await getNormals(CELL_ID, deps);
    expect(first.source).toBe("upstream");
    expect(second.source).toBe("cache");
    expect(second.normals).toEqual(first.normals);
    expect(deps.fetchArchive).toHaveBeenCalledOnce();
    expect(store.has(CELL_ID)).toBe(true);
  });

  it("shares one archive request between parallel callers", async () => {
    const { deps } = fakeDeps();
    await Promise.all([getNormals(CELL_ID, deps), getNormals(CELL_ID, deps), getNormals(CELL_ID, deps)]);
    expect(deps.fetchArchive).toHaveBeenCalledOnce();
  });
});
