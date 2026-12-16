// FP-2.1 "Done when": the fixture response maps to a WeatherBundle.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/integrations/http";
import { forecast, forecastUrl, soil0to28 } from "@/lib/integrations/open-meteo";
import { weatherBundleSchema } from "@/lib/schemas/weather";

// Recorded 2026-12-16 for the Gatundu North cell (-0.9, 36.8) with the adapter's own URL.
const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"),
  "utf8",
);
const raw = JSON.parse(FIXTURE);
const ok = () => new Response(FIXTURE, { status: 200, headers: { "content-type": "application/json" } });
const CELL = { lat: -0.9, lon: 36.8 };
const NOW = new Date("2026-12-16T08:17:00Z");

describe("Open-Meteo forecast adapter", () => {
  it("asks for the spec 2.5 variables with the ADR 0001 D1 soil layers", () => {
    const url = new URL(forecastUrl(CELL, "https://api.open-meteo.com"));
    const p = Object.fromEntries(url.searchParams);
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(p).toMatchObject({
      latitude: "-0.9",
      longitude: "36.8",
      past_days: "7",
      forecast_days: "16",
      timezone: "Africa/Nairobi",
      current: "temperature_2m,precipitation,wind_speed_10m,weather_code",
      hourly:
        "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,soil_moisture_0_to_7cm,soil_moisture_7_to_28cm",
    });
    expect(p.daily.split(",")).toHaveLength(9);
    expect(p.daily).toContain("et0_fao_evapotranspiration");
  });

  it("maps the fixture to a valid WeatherBundle", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const bundle = await forecast(CELL, { fetchImpl, now: NOW });

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(weatherBundleSchema.parse(bundle)).toEqual(bundle);
    expect(bundle).toMatchObject({
      cellId: "-0.9_36.8",
      timezone: "Africa/Nairobi",
      model: "open-meteo/forecast",
      fetchedAt: "2026-12-16T08:17:00.000Z",
      gridPoint: { lat: raw.latitude, lon: raw.longitude, elevationM: raw.elevation },
    });
    // 7 past days + 16 forecast days, every hour of them.
    expect(bundle.daily).toHaveLength(23);
    expect(bundle.hourly).toHaveLength(23 * 24);
    expect(bundle.daily[0].date).toBe(raw.daily.time[0]);

    const d = bundle.daily[10];
    expect(d).toEqual({
      date: raw.daily.time[10],
      weatherCode: raw.daily.weather_code[10],
      tempMaxC: raw.daily.temperature_2m_max[10],
      tempMinC: raw.daily.temperature_2m_min[10],
      rainMm: raw.daily.precipitation_sum[10],
      rainChancePct: raw.daily.precipitation_probability_max[10],
      et0Mm: raw.daily.et0_fao_evapotranspiration[10],
      windMaxKmh: raw.daily.wind_speed_10m_max[10],
      gustMaxKmh: raw.daily.wind_gusts_10m_max[10],
      sunshineHours: Number((raw.daily.sunshine_duration[10] / 3600).toFixed(1)),
    });
    expect(bundle.current).toEqual({
      time: raw.current.time,
      tempC: raw.current.temperature_2m,
      rainMm: raw.current.precipitation,
      windKmh: raw.current.wind_speed_10m,
      weatherCode: raw.current.weather_code,
    });
    const h = bundle.hourly[30];
    expect(h).toMatchObject({
      time: raw.hourly.time[30],
      tempC: raw.hourly.temperature_2m[30],
      humidityPct: raw.hourly.relative_humidity_2m[30],
      rainMm: raw.hourly.precipitation[30],
      windKmh: raw.hourly.wind_speed_10m[30],
    });
    expect(h.soilMoisture0to28).toBeCloseTo(
      (raw.hourly.soil_moisture_0_to_7cm[30] * 7 + raw.hourly.soil_moisture_7_to_28cm[30] * 21) / 28,
      3,
    );
  });

  it("keeps the forecast tail's missing soil values as null (ADR 0001 §5)", async () => {
    const bundle = await forecast(CELL, { fetchImpl: async () => ok(), now: NOW });
    const nulls = bundle.hourly.filter((h) => h.soilMoisture0to28 === null);
    expect(nulls.length).toBeGreaterThan(0);
    expect(bundle.hourly.at(-1)?.soilMoisture0to28).toBeNull();
    expect(soil0to28(0.3, null)).toBeNull();
    expect(soil0to28(0.2, 0.4)).toBe(0.35);
  });

  it("only sends grid-rounded coordinates", async () => {
    const fetchImpl = vi.fn(async () => ok());
    await expect(forecast({ lat: -0.93, lon: 36.8 }, { fetchImpl })).rejects.toThrow(RangeError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("retries twice on server errors, then gives up", async () => {
    const fetchImpl = vi.fn(async () => new Response("busy", { status: 503 }));
    await expect(forecast(CELL, { fetchImpl, backoffMs: 0 })).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchImpl).toHaveBeenCalledTimes(3);

    const flaky = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 502 })).mockResolvedValue(ok());
    await expect(forecast(CELL, { fetchImpl: flaky, backoffMs: 0 })).resolves.toMatchObject({ cellId: "-0.9_36.8" });
    expect(flaky).toHaveBeenCalledTimes(2);
  });

  it("rejects a malformed response instead of passing it on", async () => {
    const broken = { ...raw, daily: { ...raw.daily, precipitation_sum: raw.daily.precipitation_sum.slice(1) } };
    const fetchImpl = async () => new Response(JSON.stringify(broken), { status: 200 });
    await expect(forecast(CELL, { fetchImpl })).rejects.toThrow(/different lengths/);
  });
});
