// UAT-FP-06 and UAT-FP-07 (spec 2.12) as whole-page scenarios: the Gatundu North fixture, with the forecast changed.
// Recorded on Wednesday 16 Dec 2026, in the short rains.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildAdvice, type AdviceInput } from "@/lib/advice/advice";
import { archive, forecast, recentRain } from "@/lib/integrations/open-meteo";
import type { WeatherBundle } from "@/lib/schemas/weather";
import { computeNormals } from "@/lib/weather/normals";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const CELL = { lat: -0.9, lon: 36.8 };
const NOW = new Date("2026-12-16T08:17:00Z"); // 11:17 in Nairobi
const TODAY = "2026-12-16";
const THURSDAY = "2026-12-17";

async function inputs(): Promise<AdviceInput> {
  const respond = (name: string) => async () => new Response(fixture(name));
  const [bundle, data, recent] = await Promise.all([
    forecast(CELL, { fetchImpl: respond("forecast-gatundu-north.json"), now: NOW }),
    archive(CELL, { fetchImpl: respond("archive-gatundu-north-1991-2020.json") }),
    recentRain(CELL, { fetchImpl: respond("recent-rain-gatundu-north.json") }),
  ]);
  return { bundle, now: NOW, crop: "maize", stage: "growing", normals: computeNormals("-0.9_36.8", data, NOW), recentRain: recent };
}

/** Sets the rain on the given days (daily total, spread over the afternoon hours 12:00–16:59). */
function withRain(bundle: WeatherBundle, rain: (date: string) => number | undefined): WeatherBundle {
  const daily = bundle.daily.map((d) => {
    const mm = rain(d.date);
    return mm === undefined ? d : { ...d, rainMm: mm, rainChancePct: mm > 0 ? 90 : 5 };
  });
  const hourly = bundle.hourly.map((h) => {
    const mm = rain(h.time.slice(0, 10));
    if (mm === undefined) return h;
    const hour = Number(h.time.slice(11, 13));
    return { ...h, rainMm: hour >= 12 && hour < 17 ? mm / 5 : 0 };
  });
  return { ...bundle, daily, hourly };
}

describe("UAT-FP-06: a fixture with 25 mm forecast on Thursday", () => {
  it("warns of heavy rain, Harvest & dry is Avoid, and Spray avoids Thursday", async () => {
    const base = await inputs();
    const a = buildAdvice({ ...base, bundle: withRain(base.bundle, (date) => (date === THURSDAY ? 25 : undefined)) });

    expect(a.warnings.map((w) => w.key)).toContain("heavyRain");
    expect(a.warnings[0]).toMatchObject({ key: "heavyRain" });
    expect(a.jobs.harvest.status).toBe("avoid");
    const spray = a.jobs.spray.values as { goodDates?: string[] };
    expect(spray.goodDates ?? []).not.toContain(THURSDAY);
  });
});

describe("UAT-FP-07: a fixture with no rain for 12 days in season", () => {
  it("warns of a dry spell, Plant is Avoid, and Irrigate gives the millimetres", async () => {
    const base = await inputs();
    const dry = (date: string) => (date >= TODAY && date < "2026-12-28" ? 0 : undefined); // 16–27 Dec: 12 days
    const a = buildAdvice({ ...base, bundle: withRain(base.bundle, dry) });

    expect(a.season).toMatchObject({ kind: "in", key: "short" });
    expect(a.warnings.map((w) => w.key)).toContain("drySpell");
    expect(a.jobs.plant.status).toBe("avoid");
    expect(a.jobs.irrigate.status).not.toBe("good");
    const irrigate = a.jobs.irrigate.values as { gapMm: number; useMm: number };
    expect(irrigate.gapMm).toBeGreaterThan(0);
    expect(irrigate.useMm).toBeGreaterThan(0);
  });
});
