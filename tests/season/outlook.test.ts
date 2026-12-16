// FP-4.2: the season page's data and caption. Fixtures: Gatundu North, recorded on 2026-12-16 (short rains, day 76 counting 1 October as day 0).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildAdvice } from "@/lib/advice/advice";
import { archive, forecast, recentRain } from "@/lib/integrations/open-meteo";
import type { Normals } from "@/lib/schemas/normals";
import type { RecentRainDays, WeatherBundle } from "@/lib/schemas/weather";
import { partOfMonth, rainyDaysCaption, seasonCaption } from "@/lib/season/caption";
import { buildOutlook, SeasonTodayMissingError, type SeasonOutlook } from "@/lib/season/outlook";
import { computeNormals } from "@/lib/weather/normals";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const CELL = { lat: -0.9, lon: 36.8 };
const NOW = new Date("2026-12-16T08:17:00Z");

let bundle: WeatherBundle;
let normals: Normals;
let recent: RecentRainDays;

beforeAll(async () => {
  const respond = (name: string) => async () => new Response(fixture(name));
  const [b, data, r] = await Promise.all([
    forecast(CELL, { fetchImpl: respond("forecast-gatundu-north.json"), now: NOW }),
    archive(CELL, { fetchImpl: respond("archive-gatundu-north-1991-2020.json") }),
    recentRain(CELL, { fetchImpl: respond("recent-rain-gatundu-north.json") }),
  ]);
  bundle = b;
  normals = computeNormals("-0.9_36.8", data, NOW);
  recent = r;
});

describe("buildOutlook in a season", () => {
  it("agrees with the advice page's season card", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: recent });
    const advice = buildAdvice({ bundle, now: NOW, crop: "maize", stage: "growing", normals, recentRain: recent });
    expect(o.phase).toBe("in");
    expect(o.season).toMatchObject({ key: "short", year: 2026, start: "2026-10-01", end: "2026-12-31" });
    expect(o.dayIndex).toBe(76);
    if (advice.season.kind !== "in") throw new Error("expected a season");
    expect(o.rainSoFar.mm).toBe(advice.season.rainSoFarMm);
    expect(o.rainSoFar.normal).toEqual(advice.season.normal);
    expect(o.rainSoFar.status).toBe(advice.season.status);
    expect(o.onset.date).toBe(advice.season.onsetDate);
  });

  it("adds up the rain day by day to today", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: recent });
    expect(o.observed).toHaveLength(77);
    for (let i = 1; i < o.observed.length; i++) expect(o.observed[i]).toBeGreaterThanOrEqual(o.observed[i - 1]);
    expect(o.observed.at(-1)).toBe(o.rainSoFar.mm);
    expect(o.band?.p50).toHaveLength(92);
  });

  it("rates the onset and the dry spell against the usual quartiles", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: recent });
    expect(o.onset.usual).not.toBeNull();
    expect(["early", "normal", "late"]).toContain(o.onset.status);
    expect(o.drySpell.days).toBeGreaterThanOrEqual(0);
    expect(o.drySpell.usual).toEqual(normals.seasons.short.longestDrySpellDays);
    expect(["shorter", "normal", "longer"]).toContain(o.drySpell.status);
  });

  it("counts rainy days per month; December is so far + forecast", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: recent });
    expect(o.rainyDays.map((m) => m.month)).toEqual([10, 11, 12]);
    expect(o.rainyDays.map((m) => m.partial)).toEqual([false, false, true]);
    expect(o.rainyDays[0].normal).toBe(Math.round(normals.rainyDaysPerMonth[9].p50));
    for (const m of o.rainyDays) expect(m.observed).not.toBeNull();
  });

  it("offers the next season's planting windows once the usual onset has passed", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: recent });
    expect(o.windows.season).toBe("long");
    expect(o.windows.year).toBe(2027);
    expect(o.windows.crops.map((c) => c.crop)).toEqual(["maize", "beans", "tomatoes", "kale", "potatoes"]);
    expect(o.windows.crops[0].days).toBe(180);
  });

  it("knows nothing about the rain so far without the season's record", () => {
    const o = buildOutlook({ bundle, now: NOW, normals, recentRain: null });
    expect(o.known).toBe(false);
    expect(o.observed).toEqual([]);
    expect(o.rainSoFar.mm).toBeNull();
    expect(o.onset.status).toBeNull();
    expect(seasonCaption(o)).toBe("this season's rain is not available right now.");
  });

  it("throws when the forecast does not reach today", () => {
    expect(() => buildOutlook({ bundle, now: new Date("2027-03-01T08:00:00Z"), normals, recentRain: recent })).toThrow(
      SeasonTodayMissingError,
    );
  });
});

describe("buildOutlook between seasons", () => {
  it("shows the next season's band, total and usual onset", () => {
    // Move the bundle into January: between the short and the long rains.
    const jan = {
      ...bundle,
      daily: bundle.daily.map((d, i) => ({ ...d, date: `2027-01-${String(i + 1).padStart(2, "0")}` })),
    };
    const o = buildOutlook({ bundle: jan, now: new Date("2027-01-10T08:00:00Z"), normals, recentRain: null });
    expect(o.phase).toBe("between");
    expect(o.season).toMatchObject({ key: "long", year: 2027, start: "2027-03-01" });
    expect(o.dayIndex).toBeNull();
    expect(o.observed).toEqual([]);
    expect(o.band).toBe(normals.seasons.long.cumulativeRainMm);
    expect(o.rainSoFar.normal?.p50).toBe(normals.seasons.long.cumulativeRainMm.p50.at(-1));
    expect(o.rainyDays).toEqual([]);
    expect(seasonCaption(o)).toMatch(/^the long rains usually start between \d+ March and \d+ (March|April), and a normal season brings \d+–\d+ mm\.$/);
  });
});

describe("partOfMonth", () => {
  it.each([
    ["2026-10-01", "early October"],
    ["2026-10-10", "early October"],
    ["2026-11-11", "mid-November"],
    ["2026-12-20", "mid-December"],
    ["2026-12-21", "late December"],
  ])("%s is %s", (date, expected) => {
    expect(partOfMonth(date)).toBe(expected);
  });
});

describe("seasonCaption (FP-4.2 Done when)", () => {
  const base: SeasonOutlook = {
    today: "2026-12-16",
    phase: "in",
    season: { key: "short", year: 2026, start: "2026-10-01", end: "2026-12-31", lengthDays: 92 },
    dayIndex: 76,
    known: true,
    band: null,
    observed: [],
    next7Mm: 24.4,
    onset: { date: "2026-10-05", usual: null, status: null },
    rainSoFar: { mm: 266, normal: { p25: 235, p50: 262, p75: 295 }, status: "normal" },
    drySpell: { days: 6, usual: null, status: null },
    rainyDays: [],
    windows: { season: "long", year: 2027, usual: null, crops: [] },
  };
  const withRain = (mm: number, status: "below" | "normal" | "above") => ({
    ...base,
    rainSoFar: { ...base.rainSoFar, mm, status },
  });

  it("says below normal", () => {
    expect(seasonCaption(withRain(180, "below"))).toBe(
      "less rain than normal for mid-December: 180 mm so far, against a usual 235–295 mm. About 24 mm more is forecast for the next 7 days.",
    );
  });

  it("says normal", () => {
    expect(seasonCaption(withRain(266, "normal"))).toBe(
      "rain is about normal for mid-December: 266 mm so far, within the usual 235–295 mm. About 24 mm more is forecast for the next 7 days.",
    );
  });

  it("says above normal", () => {
    expect(seasonCaption(withRain(359.4, "above"))).toBe(
      "more rain than normal for mid-December: 359 mm so far, against a usual 235–295 mm. About 24 mm more is forecast for the next 7 days.",
    );
  });

  it("changes with the date and the forecast", () => {
    expect(seasonCaption({ ...withRain(40, "below"), today: "2026-10-04", next7Mm: 0.4 })).toBe(
      "less rain than normal for early October: 40 mm so far, against a usual 235–295 mm. The next 7 days look dry.",
    );
    expect(seasonCaption({ ...withRain(300, "above"), next7Mm: null })).toBe(
      "more rain than normal for mid-December: 300 mm so far, against a usual 235–295 mm.",
    );
  });

  it("waits for the normals", () => {
    expect(seasonCaption({ ...base, rainSoFar: { mm: 266, normal: null, status: null } })).toMatch(/still working out/);
  });
});

describe("rainyDaysCaption", () => {
  const month = (month: number, observed: number | null, normal: number) => ({ year: 2026, month, observed, normal, partial: false });

  it("groups the months by more, fewer and about the same", () => {
    expect(rainyDaysCaption([month(10, 9, 11), month(11, 14, 13), month(12, 20, 9)])).toBe(
      "More rainy days than normal in December. Fewer rainy days than normal in October. About the usual number of rainy days in November.",
    );
    expect(rainyDaysCaption([month(10, 25, 14), month(11, 28, 22), month(12, 24, 13)])).toBe(
      "More rainy days than normal in October, November and December.",
    );
  });

  it("leaves out months not known yet", () => {
    expect(rainyDaysCaption([month(3, 2, 6), month(4, null, 12)])).toBe("Fewer rainy days than normal in March.");
  });
});
