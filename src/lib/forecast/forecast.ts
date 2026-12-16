// The forecast page (FP-4.1; spec 2.2 "Forecast"): 16 days from today with a "good for" note per day, and the next
// 48 hours of temperature and rain. Pure: the page loads the bundle and renders the result.
import { nairobiNow } from "@/lib/advice/advice";
import { rulesConfig } from "@/lib/advice/rules.config";
import type { Status } from "@/lib/advice/rules/types";
import type { WeatherBundle, WeatherDay, WeatherHour } from "@/lib/schemas/weather";

export const FORECAST_DAYS = 16;
export const NEXT_HOURS = 48;
export const RAIN_STEP_HOURS = 2;

/**
 * What a day suits, from the advice limits (spec 2.6; ADR 0010 §1): heavy rain (≥ 15 mm, the plant rule's heavy-rain
 * day) keeps people off the fields; a rainy day (≥ 1 mm) suits planting if the soil is moist; a dry day suits
 * spraying and drying when the wind is at most the spray rule's "windy" limit (20 km/h), otherwise only drying.
 */
export type GoodForKey = "stayOff" | "planting" | "spraying" | "drying";
export type GoodFor = { key: GoodForKey; status: Status };

export function goodFor(day: Pick<WeatherDay, "rainMm" | "windMaxKmh">): GoodFor | null {
  if (day.rainMm === null) return null;
  if (day.rainMm >= rulesConfig.plant.heavyRainDayMm) return { key: "stayOff", status: "avoid" };
  if (day.rainMm >= rulesConfig.dryDayMm) return { key: "planting", status: "caution" };
  if (day.windMaxKmh !== null && day.windMaxKmh <= rulesConfig.spray.windyUpToKmh) {
    return { key: "spraying", status: "good" };
  }
  return { key: "drying", status: "good" };
}

export type ForecastDay = WeatherDay & { goodFor: GoodFor | null };
export type HourPoint = { time: string; tempC: number | null };
export type RainStep = { time: string; rainMm: number | null };

export type Forecast = {
  now: string;
  today: string;
  days: ForecastDay[];
  /** One point per hour for the next 48 hours, from the start of the current hour. */
  temperature: HourPoint[];
  /** Rain per 2 hours for the same 48 hours, from the start of the current 2-hour block. */
  rain: RainStep[];
};

export class ForecastTodayMissingError extends Error {
  constructor(today: string) {
    super(`The forecast has no day ${today}`);
    this.name = "ForecastTodayMissingError";
  }
}

/** Sum of the known values; null only when every value is missing. */
function sum(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) * 10) / 10 : null;
}

export function buildForecast(bundle: WeatherBundle, clock: Date): Forecast {
  const now = nairobiNow(clock);
  const today = now.slice(0, 10);
  const t = bundle.daily.findIndex((d) => d.date === today);
  if (t < 0) throw new ForecastTodayMissingError(today);
  const days = bundle.daily.slice(t, t + FORECAST_DAYS).map((d) => ({ ...d, goodFor: goodFor(d) }));

  const hour = `${now.slice(0, 13)}:00`;
  const h = bundle.hourly.findIndex((x) => x.time >= hour);
  const hours: WeatherHour[] = h < 0 ? [] : bundle.hourly.slice(h, h + NEXT_HOURS);
  const temperature = hours.map((x) => ({ time: x.time, tempC: x.tempC }));

  const block = Number(now.slice(11, 13)) - (Number(now.slice(11, 13)) % RAIN_STEP_HOURS);
  const blockStart = `${today}T${String(block).padStart(2, "0")}:00`;
  const b = bundle.hourly.findIndex((x) => x.time >= blockStart);
  const rainHours = b < 0 ? [] : bundle.hourly.slice(b, b + NEXT_HOURS);
  const rain: RainStep[] = [];
  for (let i = 0; i + RAIN_STEP_HOURS <= rainHours.length; i += RAIN_STEP_HOURS) {
    const step = rainHours.slice(i, i + RAIN_STEP_HOURS);
    rain.push({ time: step[0].time, rainMm: sum(step.map((x) => x.rainMm)) });
  }

  return { now, today, days, temperature, rain };
}

/** Highest and lowest temperature in the next 48 hours, for the caption. */
export function temperatureRange(points: readonly HourPoint[]) {
  const known = points.filter((p): p is { time: string; tempC: number } => p.tempC !== null);
  if (!known.length) return null;
  const warmest = known.reduce((a, b) => (b.tempC > a.tempC ? b : a));
  const coolest = known.reduce((a, b) => (b.tempC < a.tempC ? b : a));
  return { warmest, coolest };
}

/** Total rain in the next 48 hours and the wettest 2-hour block, for the caption. */
export function rainSummary(steps: readonly RainStep[]) {
  const total = sum(steps.map((s) => s.rainMm));
  const wettest = steps.reduce<RainStep | null>(
    (a, b) => ((b.rainMm ?? 0) > (a?.rainMm ?? 0) ? b : a),
    null,
  );
  return { totalMm: total, wettest: wettest && (wettest.rainMm ?? 0) > 0 ? wettest : null };
}
