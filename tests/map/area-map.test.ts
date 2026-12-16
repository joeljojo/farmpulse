// FP-4.3: the county rain map. "Done when": the map loads with one Firestore read; the cron run is logged.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isCronRequest } from "@/lib/api/cron-auth";
import { countyRain, countyRainUrl } from "@/lib/integrations/open-meteo";
import {
  AREA_MAP_MAX_AGE_MS,
  buildAreaMap,
  countyPoints,
  getAreaMap,
  runAreaMapJob,
  type AreaMapDeps,
} from "@/lib/map/area-map";
import { stepLabels, stepOf } from "@/lib/map/bins";
import { mapCaption, mapView, wetterText } from "@/lib/map/view";
import { areaMapSchema, type AreaMap } from "@/lib/schemas/area-map";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/county-rain-47.json"),
  "utf8",
);
const NOW = new Date("2026-12-16T03:00:00Z");
const HOUR = 60 * 60 * 1000;

async function fixtureMap(): Promise<AreaMap> {
  const points = await countyPoints();
  const answers = await countyRain(points, { fetchImpl: async () => new Response(FIXTURE) });
  return buildAreaMap(points, answers);
}

describe("countyRain adapter", () => {
  it("asks once for all 47 county points, 16 days of daily rain", async () => {
    const points = await countyPoints();
    expect(points).toHaveLength(47);
    const p = Object.fromEntries(new URL(countyRainUrl(points, "https://api.open-meteo.com")).searchParams);
    expect(p.latitude.split(",")).toHaveLength(47);
    expect(p.longitude.split(",")).toHaveLength(47);
    expect(p).toMatchObject({ daily: "precipitation_sum", forecast_days: "16", timezone: "Africa/Nairobi" });
    for (const pt of points) expect(Math.round(pt.lat * 10) / 10).toBe(pt.lat);
  });

  it("refuses an answer for fewer points than asked", async () => {
    const points = await countyPoints();
    const short = JSON.stringify(JSON.parse(FIXTURE).slice(0, 46));
    await expect(countyRain(points, { fetchImpl: async () => new Response(short), retries: 0 })).rejects.toThrow(/46 of 47/);
  });
});

describe("buildAreaMap", () => {
  it("adds up 7 and 16 days per county and ranks them, 1 = wettest", async () => {
    const map = await fixtureMap();
    expect(areaMapSchema.parse(map)).toEqual(map);
    expect(map.from).toBe("2026-12-16");
    expect(map.to).toBe("2026-12-31");
    const raw = JSON.parse(FIXTURE) as { daily: { precipitation_sum: number[] } }[];
    const points = await countyPoints();
    const kiambu = map.counties.find((c) => c.slug === "kiambu")!;
    const i = points.findIndex((p) => p.slug === "kiambu");
    const sum = (n: number) => Math.round(raw[i].daily.precipitation_sum.slice(0, n).reduce((a, b) => a + b, 0) * 10) / 10;
    expect(kiambu.rain7Mm).toBeCloseTo(sum(7), 1);
    expect(kiambu.rain16Mm).toBeCloseTo(sum(16), 1);
    const wettest = map.counties.reduce((a, b) => ((b.rain7Mm ?? 0) > (a.rain7Mm ?? 0) ? b : a));
    expect(wettest.rank7).toBe(1);
    for (const c of map.counties) expect(c.rank16).toBeGreaterThanOrEqual(1);
  });

  it("gives tied counties the same rank and unknown ones none", () => {
    const pts = ["a", "b", "c", "d"].map((slug) => ({ slug, name: slug.toUpperCase(), lat: 0, lon: 37 }));
    const answer = (mm: (number | null)[]) => ({ days: mm.map((rainMm, i) => ({ date: `2026-12-${16 + i}`, rainMm })) });
    const week = (v: number | null) => answer(Array.from({ length: 16 }, () => v));
    const map = buildAreaMap(pts, [week(2), week(1), week(2), week(null)]);
    expect(map.counties.map((c) => c.rank7)).toEqual([1, 3, 1, null]);
    expect(map.counties[3].rain16Mm).toBeNull();
  });
});

function deps(overrides: Partial<AreaMapDeps> = {}) {
  return {
    read: vi.fn<AreaMapDeps["read"]>(async () => null),
    write: vi.fn<AreaMapDeps["write"]>(async () => {}),
    points: vi.fn<AreaMapDeps["points"]>(countyPoints),
    fetchRain: vi.fn<AreaMapDeps["fetchRain"]>((points) => countyRain(points, { fetchImpl: async () => new Response(FIXTURE) })),
    logRun: vi.fn<AreaMapDeps["logRun"]>(async () => {}),
    now: () => NOW,
    ...overrides,
  };
}

describe("getAreaMap (FP-4.3 Done when: one Firestore read)", () => {
  it("uses the stored map with one read and nothing else", async () => {
    const map = await fixtureMap();
    const d = deps({ read: vi.fn(async () => ({ data: map, fetchedAt: new Date(NOW.getTime() - 5 * HOUR), ageMs: 5 * HOUR })) });
    const result = await getAreaMap(d);
    expect(result).toMatchObject({ source: "cache", ageMs: 5 * HOUR });
    expect(result?.map).toEqual(map);
    expect(d.read).toHaveBeenCalledTimes(1);
    expect(d.fetchRain).not.toHaveBeenCalled();
    expect(d.write).not.toHaveBeenCalled();
  });

  it("builds and stores the map on demand when it is missing", async () => {
    const d = deps();
    const result = await getAreaMap(d);
    expect(result?.source).toBe("upstream");
    expect(d.fetchRain).toHaveBeenCalledTimes(1);
    expect(d.write).toHaveBeenCalledTimes(1);
  });

  it("rebuilds a map older than a day, and keeps showing it if Open-Meteo is down", async () => {
    const map = await fixtureMap();
    const old = { data: map, fetchedAt: new Date(NOW.getTime() - AREA_MAP_MAX_AGE_MS - HOUR), ageMs: AREA_MAP_MAX_AGE_MS + HOUR };
    const down = deps({ read: vi.fn(async () => old), fetchRain: vi.fn(async () => Promise.reject(new Error("503"))) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getAreaMap(down)).toMatchObject({ source: "stale" });
    expect(await getAreaMap(deps({ fetchRain: vi.fn(async () => Promise.reject(new Error("503"))) }))).toBeNull();
  });
});

describe("runAreaMapJob (FP-4.3 Done when: cron run logged)", () => {
  it("stores the map and logs a successful run", async () => {
    const d = deps();
    const run = await runAreaMapJob(d);
    expect(run).toMatchObject({ job: "area-map", ok: true, startedAt: NOW.toISOString() });
    expect(run.detail).toBe("47 of 47 counties, 2026-12-16 to 2026-12-31");
    expect(d.write).toHaveBeenCalledTimes(1);
    expect(d.logRun).toHaveBeenCalledWith(`area-map_${NOW.toISOString()}`, run);
  });

  it("logs a failed run without throwing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps({ fetchRain: vi.fn(async () => Promise.reject(new Error("Open-Meteo 503"))) });
    const run = await runAreaMapJob(d);
    expect(run).toMatchObject({ ok: false, detail: "Open-Meteo 503" });
    expect(d.write).not.toHaveBeenCalled();
    expect(d.logRun).toHaveBeenCalledTimes(1);
  });
});

describe("cron auth", () => {
  const h = (value?: string) => new Headers(value ? { authorization: value } : {});
  it("accepts only the configured Bearer secret", () => {
    expect(isCronRequest(h("Bearer s3cret"), "s3cret")).toBe(true);
    expect(isCronRequest(h("Bearer wrong"), "s3cret")).toBe(false);
    expect(isCronRequest(h("s3cret"), "s3cret")).toBe(false);
    expect(isCronRequest(h(), "s3cret")).toBe(false);
  });

  it("refuses everything when no secret is configured", () => {
    expect(isCronRequest(h("Bearer "), "")).toBe(false);
    expect(isCronRequest(h("Bearer undefined"), undefined)).toBe(false);
  });
});

describe("legend steps", () => {
  it.each([
    [0, 7, 0],
    [4.9, 7, 0],
    [5, 7, 1],
    [35.9, 7, 4],
    [36, 7, 5],
    [120, 16, 5],
    [9, 16, 0],
  ] as const)("%s mm over %s days is step %s", (mm, period, step) => {
    expect(stepOf(mm, period)).toBe(step);
  });

  it("labels the steps as in the mockup", () => {
    expect(stepLabels(7)).toEqual(["< 5", "5–12", "12–20", "20–28", "28–36", "36+"]);
    expect(stepOf(null, 7)).toBeNull();
  });
});

describe("mapView", () => {
  it("ranks, lists the wettest and driest five and places the visitor's county", async () => {
    const map = await fixtureMap();
    const v = mapView(map, 7, "kiambu");
    expect(v.rows).toHaveLength(47);
    expect(v.wettest).toHaveLength(5);
    expect(v.driest).toHaveLength(5);
    expect(v.wettest[0].mm).toBeGreaterThanOrEqual(v.wettest[4].mm!);
    expect(v.driest[0].mm).toBeLessThanOrEqual(v.driest[4].mm!);
    expect(v.others).toBe(46);
    const kiambu = v.yours!;
    expect(v.wetterThan).toBe(v.rows.filter((r) => r.slug !== "kiambu" && r.mm! < kiambu.mm!).length);
    expect(wetterText(v)).toBe(`Wetter than ${v.wetterThan} of the other 46 counties`);
    expect(mapCaption(v)).toContain(`Kiambu, your county, expects ${Math.round(kiambu.mm!)} mm.`);
  });

  it("words the extremes", async () => {
    const map = await fixtureMap();
    const v = mapView(map, 7, "kiambu");
    expect(wetterText({ ...v, wetterThan: 0 })).toBe("Not wetter than any other county");
    expect(wetterText({ ...v, wetterThan: 46 })).toBe("Wetter than all 46 other counties");
  });
});
