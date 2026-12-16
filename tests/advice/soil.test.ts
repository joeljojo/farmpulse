// FP-3.4 "Done when": unit test with fixture terciles.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dailySoilMoisture, gaugePosition, soilReadings, soilWetness } from "@/lib/advice/soil";
import { archive, forecast } from "@/lib/integrations/open-meteo";
import { computeNormals } from "@/lib/weather/normals";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const CELL = { lat: -0.9, lon: 36.8 };

/** Terciles and forecast recorded for Gatundu North (-0.9, 36.8) on 2026-12-16. */
async function gatunduNorth() {
  const data = await archive(CELL, { fetchImpl: async () => new Response(fixture("archive-gatundu-north-1991-2020.json")) });
  const normals = computeNormals("-0.9_36.8", data, new Date("2026-12-16T08:00:00Z"));
  const bundle = await forecast(CELL, {
    fetchImpl: async () => new Response(fixture("forecast-gatundu-north.json")),
    now: new Date("2026-12-16T08:17:00Z"),
  });
  return { terciles: normals.soilMoisture0to28, bundle };
}

const T = { min: 0.2, p33: 0.3, p67: 0.4, max: 0.5 };

describe("soilWetness", () => {
  it.each([
    [0.299, "dry"],
    [0.3, "moist"],
    [0.35, "moist"],
    [0.4, "moist"],
    [0.401, "wet"],
  ] as const)("%f is %s", (value, state) => {
    expect(soilWetness(value, T)).toBe(state);
  });
});

describe("gaugePosition", () => {
  it.each([
    [0.1, 0],
    [0.2, 0],
    [0.25, 1 / 6],
    [0.3, 1 / 3],
    [0.35, 0.5],
    [0.4, 2 / 3],
    [0.45, 5 / 6],
    [0.6, 1],
  ])("%f sits at %f", (value, position) => {
    expect(gaugePosition(value, T)).toBeCloseTo(position, 6);
  });

  it("puts the needle in the band the word names", () => {
    for (const v of [0.2, 0.299, 0.3, 0.35, 0.4, 0.401, 0.5]) {
      const pos = gaugePosition(v, T);
      const state = soilWetness(v, T);
      if (state === "dry") expect(pos).toBeLessThan(1 / 3);
      if (state === "moist") expect(pos >= 1 / 3 && pos <= 2 / 3).toBe(true);
      if (state === "wet") expect(pos).toBeGreaterThan(2 / 3);
    }
  });
});

describe("with the Gatundu North fixtures", () => {
  it("uses this cell's 1991–2020 terciles", async () => {
    const { terciles } = await gatunduNorth();
    expect(terciles.p33).toBeCloseTo(0.321, 3);
    expect(terciles.p67).toBeCloseTo(0.382, 3);
    expect(terciles.min).toBeLessThan(terciles.p33);
    expect(terciles.max).toBeGreaterThan(terciles.p67);
  });

  it("reads the forecast soil as Dry / Moist / Wet per day", async () => {
    const { terciles, bundle } = await gatunduNorth();
    const dates = bundle.daily.map((d) => d.date);
    const readings = soilReadings(bundle.hourly, dates, terciles);
    expect(readings).toHaveLength(23);
    // Mid-December 2026 was dry here: 0.255 m³/m³ against a lower tercile of 0.321.
    const today = readings[dates.indexOf("2026-12-16")];
    expect(today).toMatchObject({ date: "2026-12-16", state: "dry" });
    expect(today?.value).toBeCloseTo(0.255, 3);
    expect(today?.position).toBeCloseTo(0.17, 2);
    // The last day has hours without soil values (ADR 0001 §5) but still a reading from the known ones.
    expect(readings.every((r) => r?.state === "dry")).toBe(true);
  });

  it("averages the known hours of a day", () => {
    const hours = [
      { time: "2026-12-16T00:00", soilMoisture0to28: 0.3 },
      { time: "2026-12-16T01:00", soilMoisture0to28: null },
      { time: "2026-12-16T02:00", soilMoisture0to28: 0.4 },
      { time: "2026-12-17T00:00", soilMoisture0to28: 0.9 },
    ];
    expect(dailySoilMoisture(hours, "2026-12-16")).toBeCloseTo(0.35, 6);
    expect(dailySoilMoisture(hours, "2026-12-18")).toBeNull();
  });
});
