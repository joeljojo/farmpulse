// Open-Meteo weather adapter (spec 2.5, FP-2.1). Forecast for one 0.1° grid cell, mapped to a WeatherBundle.
// Soil layers follow ADR 0001 D1 (0–7 and 7–28 cm, weighted to 0–28 cm), not the spec's four thin layers.
import "server-only";

import { z } from "zod";
import { cellId, roundToGrid } from "@/lib/advice/grid";
import { fetchJson, UpstreamError, type FetchJsonOptions } from "@/lib/integrations/http";
import { weatherBundleSchema, type WeatherBundle } from "@/lib/schemas/weather";

const DEFAULT_BASE = "https://api.open-meteo.com";
export const TIMEZONE = "Africa/Nairobi";
export const PAST_DAYS = 7;
export const FORECAST_DAYS = 16;

export const DAILY_VARIABLES = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "et0_fao_evapotranspiration",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
  "sunshine_duration",
] as const;
export const HOURLY_VARIABLES = [
  "temperature_2m",
  "relative_humidity_2m",
  "precipitation",
  "wind_speed_10m",
  "soil_moisture_0_to_7cm",
  "soil_moisture_7_to_28cm",
] as const;
export const CURRENT_VARIABLES = ["temperature_2m", "precipitation", "wind_speed_10m", "weather_code"] as const;

const series = z.array(z.number().nullable());
const columns = <K extends string>(keys: readonly K[]) =>
  z
    .object({ time: z.array(z.string()) })
    .extend(Object.fromEntries(keys.map((k) => [k, series])) as Record<K, typeof series>)
    .refine(
      (c) => {
        const cols = c as unknown as Record<string, unknown[]>;
        return keys.every((k) => cols[k].length === cols.time.length);
      },
      { message: "Open-Meteo series have different lengths" },
    );

const forecastResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number().nullable().optional(),
  timezone: z.literal(TIMEZONE),
  current: z.object({
    time: z.string(),
    temperature_2m: z.number().nullable(),
    precipitation: z.number().nullable(),
    wind_speed_10m: z.number().nullable(),
    weather_code: z.number().nullable(),
  }),
  daily: columns(DAILY_VARIABLES),
  hourly: columns(HOURLY_VARIABLES),
});
export type ForecastResponse = z.infer<typeof forecastResponseSchema>;

export type Cell = { lat: number; lon: number };
export type ForecastOptions = Pick<FetchJsonOptions, "fetchImpl" | "timeoutMs" | "retries" | "backoffMs" | "init"> & {
  now?: Date;
  baseUrl?: string;
};

const baseUrl = () => process.env.OPEN_METEO_BASE_URL || DEFAULT_BASE;

/** Only grid-rounded coordinates ever leave the server (CLAUDE.md rule 3). */
function assertGridCell({ lat, lon }: Cell) {
  if (roundToGrid(lat) !== lat || roundToGrid(lon) !== lon) {
    throw new RangeError("Open-Meteo is only asked about 0.1° grid cells");
  }
}

export function forecastUrl({ lat, lon }: Cell, base = baseUrl()): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(1),
    longitude: lon.toFixed(1),
    daily: DAILY_VARIABLES.join(","),
    hourly: HOURLY_VARIABLES.join(","),
    current: CURRENT_VARIABLES.join(","),
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
    timezone: TIMEZONE,
  });
  return `${base}/v1/forecast?${params}`;
}

const round = (v: number | null, places: number) => (v === null ? null : Number(v.toFixed(places)));
const secondsToHours = (s: number | null) => (s === null ? null : round(s / 3600, 1));

/** 7 : 21 thickness weights (ADR 0001 D1). Null when either layer is missing, as in the forecast tail. */
export function soil0to28(top: number | null, below: number | null): number | null {
  return top === null || below === null ? null : round((top * 7 + below * 21) / 28, 3);
}

/** Map Open-Meteo's column arrays to the app's WeatherBundle. Pure. */
export function toWeatherBundle(cell: Cell, body: ForecastResponse, fetchedAt: Date): WeatherBundle {
  const { daily: d, hourly: h, current: c } = body;
  return weatherBundleSchema.parse({
    cellId: cellId(cell.lat, cell.lon),
    gridPoint: { lat: body.latitude, lon: body.longitude, elevationM: body.elevation ?? null },
    timezone: TIMEZONE,
    model: "open-meteo/forecast",
    fetchedAt: fetchedAt.toISOString(),
    current: {
      time: c.time,
      tempC: c.temperature_2m,
      rainMm: c.precipitation,
      windKmh: c.wind_speed_10m,
      weatherCode: c.weather_code,
    },
    daily: d.time.map((date, i) => ({
      date,
      weatherCode: d.weather_code[i],
      tempMaxC: d.temperature_2m_max[i],
      tempMinC: d.temperature_2m_min[i],
      rainMm: d.precipitation_sum[i],
      rainChancePct: d.precipitation_probability_max[i],
      et0Mm: d.et0_fao_evapotranspiration[i],
      windMaxKmh: d.wind_speed_10m_max[i],
      gustMaxKmh: d.wind_gusts_10m_max[i],
      // Open-Meteo gives seconds (ADR 0001).
      sunshineHours: secondsToHours(d.sunshine_duration[i]),
    })),
    hourly: h.time.map((time, i) => ({
      time,
      tempC: h.temperature_2m[i],
      humidityPct: h.relative_humidity_2m[i],
      rainMm: h.precipitation[i],
      windKmh: h.wind_speed_10m[i],
      soilMoisture0to28: soil0to28(h.soil_moisture_0_to_7cm[i], h.soil_moisture_7_to_28cm[i]),
    })),
  });
}

/**
 * Forecast for one grid cell: current conditions, 7 past and 16 forecast days, and every hour of them.
 * 8 s timeout and 2 retries (spec 2.5). Throws UpstreamError or a ZodError; caching is FP-2.2's job.
 */
export async function forecast(cell: Cell, options: ForecastOptions = {}): Promise<WeatherBundle> {
  assertGridCell(cell);
  const { now = new Date(), baseUrl: base, timeoutMs = 8000, retries = 2, ...rest } = options;
  const body = await fetchJson(forecastUrl(cell, base), forecastResponseSchema, { timeoutMs, retries, ...rest });
  return toWeatherBundle(cell, body, now);
}

// ---------------------------------------------------------------------------------------------------------------
// Archive (FP-2.3): 1991–2020 daily rain and daily soil means for the normals. One request, about 330 KB.
// ADR 0001: daily soil means instead of the spec's hourly series (D1), and a 60 s timeout (D2).

const ARCHIVE_BASE = "https://archive-api.open-meteo.com";
export const NORMALS_PERIOD = { start: "1991-01-01", end: "2020-12-31" } as const;
export const ARCHIVE_DAILY_VARIABLES = [
  "precipitation_sum",
  "soil_moisture_0_to_7cm_mean",
  "soil_moisture_7_to_28cm_mean",
] as const;

const archiveResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number().nullable().optional(),
  timezone: z.literal(TIMEZONE),
  daily: columns(ARCHIVE_DAILY_VARIABLES),
});

export type ArchiveDay = { date: string; rainMm: number | null; soilMoisture0to28: number | null };
export type Archive = {
  gridPoint: { lat: number; lon: number; elevationM: number | null };
  days: ArchiveDay[];
};

export function archiveUrl({ lat, lon }: Cell, base = ARCHIVE_BASE): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(1),
    longitude: lon.toFixed(1),
    start_date: NORMALS_PERIOD.start,
    end_date: NORMALS_PERIOD.end,
    daily: ARCHIVE_DAILY_VARIABLES.join(","),
    timezone: TIMEZONE,
  });
  return `${base}/v1/archive?${params}`;
}

/**
 * Daily rain and 0–28 cm soil moisture for 1991–2020 at one grid cell. 60 s timeout and 2 retries: a cold
 * 30-year request can take over a minute, and the retry is then fast (ADR 0001 §3).
 */
export async function archive(cell: Cell, options: Omit<ForecastOptions, "now"> = {}): Promise<Archive> {
  assertGridCell(cell);
  const { baseUrl: base, timeoutMs = 60_000, retries = 2, ...rest } = options;
  const body = await fetchJson(archiveUrl(cell, base), archiveResponseSchema, { timeoutMs, retries, ...rest });
  const d = body.daily;
  return {
    gridPoint: { lat: body.latitude, lon: body.longitude, elevationM: body.elevation ?? null },
    days: d.time.map((date, i) => ({
      date,
      rainMm: d.precipitation_sum[i],
      soilMoisture0to28: soil0to28(d.soil_moisture_0_to_7cm_mean[i], d.soil_moisture_7_to_28cm_mean[i]),
    })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Recent rain (FP-3.5, ADR 0009): daily rain for the last 92 days, enough to cover a whole season so far, from the
// same forecast model as the WeatherBundle. Used for the onset rule and "rain this season so far".

/** Open-Meteo's maximum, and a season's length (rules.config.ts). */
export const RECENT_RAIN_PAST_DAYS = 92;

const recentRainResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.literal(TIMEZONE),
  daily: columns(["precipitation_sum"] as const),
});

export type RecentRain = { days: { date: string; rainMm: number | null }[] };

export function recentRainUrl({ lat, lon }: Cell, base = baseUrl()): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(1),
    longitude: lon.toFixed(1),
    daily: "precipitation_sum",
    past_days: String(RECENT_RAIN_PAST_DAYS),
    forecast_days: "1",
    timezone: TIMEZONE,
  });
  return `${base}/v1/forecast?${params}`;
}

/** Daily rain for the last 92 days and today at one grid cell. 8 s timeout and 2 retries (spec 2.5). */
export async function recentRain(cell: Cell, options: Omit<ForecastOptions, "now"> = {}): Promise<RecentRain> {
  assertGridCell(cell);
  const { baseUrl: base, timeoutMs = 8000, retries = 2, ...rest } = options;
  const body = await fetchJson(recentRainUrl(cell, base), recentRainResponseSchema, { timeoutMs, retries, ...rest });
  return {
    days: body.daily.time.map((date, i) => ({ date, rainMm: round(body.daily.precipitation_sum[i], 1) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// County rain (FP-4.3): daily rain from today for the next 16 days at the 47 county label points, in one batched
// request. With several coordinates Open-Meteo answers with an array, one entry per point, in the same order.

const countyRainResponseSchema = z.array(recentRainResponseSchema).min(1);

export function countyRainUrl(points: readonly Cell[], base = baseUrl()): string {
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(1)).join(","),
    longitude: points.map((p) => p.lon.toFixed(1)).join(","),
    daily: "precipitation_sum",
    forecast_days: String(FORECAST_DAYS),
    timezone: TIMEZONE,
  });
  return `${base}/v1/forecast?${params}`;
}

/** Daily rain for the next 16 days at each point, in order. 15 s timeout (a larger answer) and 2 retries. */
export async function countyRain(points: readonly Cell[], options: Omit<ForecastOptions, "now"> = {}): Promise<RecentRain[]> {
  points.forEach(assertGridCell);
  const { baseUrl: base, timeoutMs = 15_000, retries = 2, ...rest } = options;
  const body = await fetchJson(countyRainUrl(points, base), countyRainResponseSchema, { timeoutMs, retries, ...rest });
  if (body.length !== points.length) {
    throw new UpstreamError(`Open-Meteo answered for ${body.length} of ${points.length} points`);
  }
  return body.map((entry) => ({
    days: entry.daily.time.map((date, i) => ({ date, rainMm: round(entry.daily.precipitation_sum[i], 1) })),
  }));
}

export const openMeteo = { forecast, archive, recentRain, countyRain };
