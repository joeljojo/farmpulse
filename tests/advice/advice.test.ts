// FP-3.5: the advice page's data, worked out from the Gatundu North fixtures recorded on 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildAdvice, change, nairobiNow, TodayMissingError, type AdviceInput } from "@/lib/advice/advice";
import { archive, forecast, recentRain } from "@/lib/integrations/open-meteo";
import { computeNormals } from "@/lib/weather/normals";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const CELL = { lat: -0.9, lon: 36.8 };
const NOW = new Date("2026-12-16T08:17:00Z"); // 11:17 in Nairobi

async function inputs(): Promise<AdviceInput> {
  const respond = (name: string) => async () => new Response(fixture(name));
  const [bundle, data, recent] = await Promise.all([
    forecast(CELL, { fetchImpl: respond("forecast-gatundu-north.json"), now: NOW }),
    archive(CELL, { fetchImpl: respond("archive-gatundu-north-1991-2020.json") }),
    recentRain(CELL, { fetchImpl: respond("recent-rain-gatundu-north.json") }),
  ]);
  return {
    bundle,
    now: NOW,
    crop: "maize",
    stage: "growing",
    normals: computeNormals("-0.9_36.8", data, NOW),
    recentRain: recent,
  };
}

describe("nairobiNow", () => {
  it("is UTC+3", () => {
    expect(nairobiNow(new Date("2026-12-16T08:17:00Z"))).toBe("2026-12-16T11:17");
    expect(nairobiNow(new Date("2026-12-16T22:05:00Z"))).toBe("2026-12-17T01:05");
  });
});

describe("change", () => {
  it.each([
    [6, 35, 5, "up"],
    [35, 6, 5, "down"],
    [10, 14.9, 5, "same"],
    [28, 27, 1, "down"],
    [28, 27.5, 1, "same"],
    [null, 3, 1, "same"],
  ] as const)("%s → %s (similar within %s) is %s", (a, b, similar, expected) => {
    expect(change(a, b, similar)).toBe(expected);
  });
});

describe("buildAdvice with the Gatundu North fixtures", () => {
  it("works out the whole page", async () => {
    const a = buildAdvice(await inputs());
    expect(a.today).toBe("2026-12-16");
    expect(a.week).toEqual({ from: "2026-12-16", to: "2026-12-22" });
    expect(a.rain.days).toHaveLength(16);
    expect(a.rain.days[0].date).toBe("2026-12-16");
    expect(a.rain).toMatchObject({ totalMm: 67.8, normalMm: 28.6 });
    expect(a.compare).toEqual({
      last: { rainMm: 10.9, rainyDays: 4, maxC: 23, minC: 9 },
      next: { rainMm: 30.9, rainyDays: 6, maxC: 24, minC: 9 },
      changes: { rainMm: "up", rainyDays: "up", maxC: "up", minC: "same" },
    });
    expect(a.jobs.irrigate).toEqual({
      status: "good",
      reasonKey: "irrigate.notNeeded",
      values: { useMm: 19, rainMm: 24.3, gapMm: 0 },
    });
    expect(a.jobs.harvest).toMatchObject({ status: "avoid", reasonKey: "harvest.wet" });
    expect(a.jobs.spray).toMatchObject({ status: "good", values: { goodDates: ["2026-12-16"] } });
    expect(a.fertilise).toMatchObject({ status: "caution", reasonKey: "fertilise.lightRain", values: { rainMm: 5.8 } });
    expect(a.current.verdict).toMatchObject({ status: "good", reasonKey: "today.fieldAndSpray" });
    expect(a.warnings).toEqual([]);

    // The short rains started on 5 Oct here (12.2 + 6.5 + 11.5 mm), and the soil is Dry against this cell's history.
    expect(a.season).toMatchObject({ kind: "in", key: "short", dayIndex: 76, known: true, onsetDate: "2026-10-05" });
    expect(a.soil?.today).toMatchObject({ state: "dry" });
    expect(a.jobs.plant).toMatchObject({ status: "caution", reasonKey: "plant.soilDry" });

    for (const r of [a.jobs.plant, a.jobs.irrigate, a.jobs.spray, a.jobs.harvest, a.fertilise, a.current.verdict]) {
      expect(["good", "caution", "avoid"]).toContain(r.status);
    }
    if (a.season.kind === "in") {
      // 359 mm so far against a middle half of 148–297 mm by 16 Dec: above normal.
      expect(a.season).toMatchObject({ rainSoFarMm: 358.9, status: "above", scaleMaxMm: 400 });
      expect(a.season.normal).toEqual({ p25: 147.8, p50: 166.8, p75: 296.6 });
    }
  });

  it("uses the crop factor: kale needs more water than just-planted maize", async () => {
    const base = await inputs();
    const maize = buildAdvice({ ...base, crop: "maize", stage: "planted" }).jobs.irrigate.values.useMm as number;
    const kale = buildAdvice({ ...base, crop: "kale", stage: "flowering" }).jobs.irrigate.values.useMm as number;
    const any = buildAdvice({ ...base, crop: "any", stage: "planted" }).jobs.irrigate.values.useMm as number;
    expect(kale / maize).toBeCloseTo(1.05 / 0.3, 1);
    expect(any / maize).toBeCloseTo(1 / 0.3, 1);
  });

  it("still gives advice before the normals are computed", async () => {
    const a = buildAdvice({ ...(await inputs()), normals: null });
    expect(a.soil).toBeNull();
    expect(a.jobs.plant.reasonKey).toBe("plant.soilUnknown");
    expect(a.season).toMatchObject({ kind: "in", normal: null, status: null });
  });

  it("says the season's rain is not known without the recent-rain record", async () => {
    const a = buildAdvice({ ...(await inputs()), recentRain: null });
    expect(a.season).toMatchObject({ kind: "in", known: false, rainSoFarMm: null, onsetDate: null });
    expect(["plant.seasonUnknown", "plant.drySpell"]).toContain(a.jobs.plant.reasonKey);
  });

  it("refuses a forecast that does not include today", async () => {
    const base = await inputs();
    expect(() => buildAdvice({ ...base, now: new Date("2027-02-01T08:00:00Z") })).toThrow(TodayMissingError);
  });
});
