// FP-4.1: the forecast page's data, from the Gatundu North fixture recorded on 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rain48Caption, temperatureCaption } from "@/lib/forecast/captions";
import {
  buildForecast,
  ForecastTodayMissingError,
  goodFor,
  rainSummary,
  temperatureRange,
} from "@/lib/forecast/forecast";
import { forecast } from "@/lib/integrations/open-meteo";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const NOW = new Date("2026-12-16T08:17:00Z"); // 11:17 in Nairobi

const bundle = () =>
  forecast({ lat: -0.9, lon: 36.8 }, { fetchImpl: async () => new Response(fixture("forecast-gatundu-north.json")), now: NOW });

describe("goodFor (spec 2.6 limits)", () => {
  it.each([
    [{ rainMm: 15, windMaxKmh: 5 }, "stayOff", "avoid"],
    [{ rainMm: 32, windMaxKmh: 30 }, "stayOff", "avoid"],
    [{ rainMm: 14.9, windMaxKmh: 5 }, "planting", "caution"],
    [{ rainMm: 1, windMaxKmh: 5 }, "planting", "caution"],
    [{ rainMm: 0.9, windMaxKmh: 20 }, "spraying", "good"],
    [{ rainMm: 0, windMaxKmh: 20.1 }, "drying", "good"],
    [{ rainMm: 0, windMaxKmh: null }, "drying", "good"],
  ] as const)("%o → %s", (day, key, status) => {
    expect(goodFor(day)).toEqual({ key, status });
  });

  it("says nothing without a rain forecast", () => {
    expect(goodFor({ rainMm: null, windMaxKmh: 5 })).toBeNull();
  });
});

describe("buildForecast", () => {
  it("starts today and runs 16 days", async () => {
    const f = buildForecast(await bundle(), NOW);
    expect(f.today).toBe("2026-12-16");
    expect(f.days).toHaveLength(16);
    expect(f.days[0].date).toBe("2026-12-16");
    for (const d of f.days) expect(d.goodFor).toEqual(goodFor(d));
  });

  it("gives 48 hourly temperatures from this hour and 24 two-hour rain steps from this block", async () => {
    const b = await bundle();
    const f = buildForecast(b, NOW);
    expect(f.temperature).toHaveLength(48);
    expect(f.temperature[0].time).toBe("2026-12-16T11:00");
    expect(f.rain).toHaveLength(24);
    expect(f.rain[0].time).toBe("2026-12-16T10:00");
    expect(f.rain[1].time).toBe("2026-12-16T12:00");
    const hour = (time: string) => b.hourly.find((h) => h.time === time)!.rainMm ?? 0;
    expect(f.rain[0].rainMm).toBeCloseTo(hour("2026-12-16T10:00") + hour("2026-12-16T11:00"), 5);
  });

  it("throws when the forecast does not reach today", async () => {
    const b = await bundle();
    // Long after the forecast ends.
    expect(() => buildForecast(b, new Date("2027-03-01T08:00:00Z"))).toThrow(ForecastTodayMissingError);
  });
});

describe("48-hour summaries and captions", () => {
  const today = "2026-12-16";

  it("finds the warmest and coolest hours", () => {
    const points = [
      { time: "2026-12-16T12:00", tempC: 24 },
      { time: "2026-12-16T14:00", tempC: 26.6 },
      { time: "2026-12-17T05:00", tempC: 13.4 },
      { time: "2026-12-17T06:00", tempC: null },
    ];
    expect(temperatureRange(points)).toEqual({ warmest: points[1], coolest: points[2] });
    expect(temperatureCaption(points, today)).toBe(
      "Warmest about 27°C around 14:00 today; coolest about 13°C around 05:00 tomorrow.",
    );
    expect(temperatureCaption([{ time: "2026-12-16T12:00", tempC: null }], today)).toMatch(/no temperature forecast/);
  });

  it("totals the rain and names the wettest block", () => {
    const steps = [
      { time: "2026-12-16T12:00", rainMm: 0 },
      { time: "2026-12-16T14:00", rainMm: 1.2 },
      { time: "2026-12-17T16:00", rainMm: 3.1 },
      { time: "2026-12-17T18:00", rainMm: null },
    ];
    expect(rainSummary(steps)).toEqual({ totalMm: 4.3, wettest: steps[2] });
    expect(rain48Caption(steps, today)).toBe("About 4.3 mm of rain in the next 48 hours, most of it around 16:00 tomorrow.");
  });

  it("calls under 1 mm in total little or no rain", () => {
    expect(rain48Caption([{ time: "2026-12-16T12:00", rainMm: 0.4 }], today)).toBe("Little or no rain in the next 48 hours.");
    expect(rain48Caption([{ time: "2026-12-16T12:00", rainMm: null }], today)).toBe("Little or no rain in the next 48 hours.");
  });
});
