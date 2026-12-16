// Weather data (spec 2.5, 2.7): the forecast bundle cached per 0.1° grid cell.
// Units are in the field names: °C, mm, km/h, %, hours, m³/m³. Times are local to Africa/Nairobi, as
// Open-Meteo returns them ("2026-12-16T11:00", no offset). Any forecast value may be null (ADR 0001 §5).
import { z } from "zod";

const value = z.number().nullable();
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

export const weatherDaySchema = z.object({
  date: localDate,
  weatherCode: value,
  tempMaxC: value,
  tempMinC: value,
  rainMm: value,
  rainChancePct: value,
  et0Mm: value,
  windMaxKmh: value,
  gustMaxKmh: value,
  sunshineHours: value,
});

export const weatherHourSchema = z.object({
  time: localTime,
  tempC: value,
  humidityPct: value,
  rainMm: value,
  windKmh: value,
  /** Thickness-weighted mean of the 0–7 and 7–28 cm layers (ADR 0001 D1). */
  soilMoisture0to28: value,
});

export const weatherCurrentSchema = z.object({
  time: localTime,
  tempC: value,
  rainMm: value,
  windKmh: value,
  weatherCode: value,
});

export const weatherBundleSchema = z.object({
  /** Our 0.1° cell, the cache key ("-0.9_36.8"). */
  cellId: z.string().regex(/^-?\d{1,2}\.\d_-?\d{1,3}\.\d$/),
  /** The model grid point Open-Meteo used. Information only (ADR 0001 §4). */
  gridPoint: z.object({ lat: z.number(), lon: z.number(), elevationM: z.number().nullable() }),
  timezone: z.literal("Africa/Nairobi"),
  /** Where the data came from, e.g. "open-meteo/forecast". */
  model: z.string(),
  /** When we fetched it (ISO 8601, UTC). */
  fetchedAt: z.iso.datetime(),
  current: weatherCurrentSchema,
  /** 7 past days, today, then the forecast: 23 days in all. */
  daily: z.array(weatherDaySchema).min(1),
  /** Every hour of the same days. */
  hourly: z.array(weatherHourSchema).min(1),
});

export type WeatherDay = z.infer<typeof weatherDaySchema>;
export type WeatherHour = z.infer<typeof weatherHourSchema>;
export type WeatherCurrent = z.infer<typeof weatherCurrentSchema>;
export type WeatherBundle = z.infer<typeof weatherBundleSchema>;

/** Daily rain for the last 92 days and today (ADR 0009), cached per cell as recentRain/{lat_lon}. */
export const recentRainSchema = z.object({
  days: z.array(z.object({ date: localDate, rainMm: value })).min(1),
});
export type RecentRainDays = z.infer<typeof recentRainSchema>;
