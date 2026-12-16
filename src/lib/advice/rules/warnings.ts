// Warnings (FP-3.3; spec 2.6; ADR 0008 §9): heavy rain, dry spell, heat, cold, strong wind and fungal-disease risk.
// Each warning carries the first day it applies and the values that triggered it; the list is sorted by severity.
import { rulesConfig, type WarningKey } from "@/lib/advice/rules.config";
import { isDryDay, isRainyDay } from "@/lib/advice/season";
import type { WeatherDay, WeatherHour } from "@/lib/schemas/weather";
import { round1, type RuleValues } from "./types";

export type Warning = {
  key: WarningKey;
  /** First day affected ("YYYY-MM-DD"), and the last for a range. */
  from: string;
  to: string;
  values: RuleValues;
};

type Day = Pick<WeatherDay, "date" | "rainMm" | "tempMaxC" | "tempMinC" | "gustMaxKmh">;
type Hour = Pick<WeatherHour, "time" | "tempC" | "humidityPct">;

const w = rulesConfig.warnings;

function heavyRain(days: readonly Day[]): Warning | null {
  const c = w.heavyRain;
  for (let i = 0; i < days.length; i++) {
    const mm = days[i].rainMm;
    const next = i + 1 < days.length ? days[i + 1].rainMm : null;
    if (mm === null) continue;
    const pair = next === null ? null : mm + next;
    const pairHeavy = pair !== null && pair >= c.twoDayMm && isRainyDay(mm) && isRainyDay(next);
    if (pairHeavy) return { key: "heavyRain", from: days[i].date, to: days[i + 1].date, values: { mm: round1(pair) } };
    if (mm >= c.oneDayMm) return { key: "heavyRain", from: days[i].date, to: days[i].date, values: { mm: round1(mm) } };
  }
  return null;
}

function drySpell(days: readonly Day[]): Warning | null {
  let run = 0;
  let best = { length: 0, end: -1 };
  days.forEach((d, i) => {
    run = isDryDay(d.rainMm) ? run + 1 : 0;
    if (run > best.length) best = { length: run, end: i };
  });
  if (best.length < w.drySpell.days) return null;
  const start = best.end - best.length + 1;
  return { key: "drySpell", from: days[start].date, to: days[best.end].date, values: { days: best.length } };
}

function heat(days: readonly Day[]): Warning | null {
  const hot = days.filter((d) => d.tempMaxC !== null && d.tempMaxC >= w.heat.maxC);
  if (hot.length < w.heat.minDays) return null;
  const maxC = Math.max(...hot.map((d) => d.tempMaxC ?? -Infinity));
  return { key: "heat", from: hot[0].date, to: hot[hot.length - 1].date, values: { days: hot.length, maxC: Math.round(maxC) } };
}

function cold(days: readonly Day[]): Warning | null {
  const cold = days.filter((d) => d.tempMinC !== null && d.tempMinC <= w.cold.minC);
  if (cold.length === 0) return null;
  const minC = Math.min(...cold.map((d) => d.tempMinC ?? Infinity));
  return { key: "cold", from: cold[0].date, to: cold[cold.length - 1].date, values: { minC: Math.round(minC) } };
}

function strongWind(days: readonly Day[]): Warning | null {
  const windy = days.filter((d) => d.gustMaxKmh !== null && d.gustMaxKmh >= w.strongWind.gustKmh);
  if (windy.length === 0) return null;
  const gustKmh = Math.max(...windy.map((d) => d.gustMaxKmh ?? -Infinity));
  return { key: "strongWind", from: windy[0].date, to: windy[windy.length - 1].date, values: { gustKmh: Math.round(gustKmh) } };
}

/** Hours on a date that favour leaf disease: RH ≥ 85 % at 15–25 °C. */
export function humidHours(hours: readonly Hour[], date: string): number {
  const c = w.fungal;
  return hours.filter(
    (h) =>
      h.time.startsWith(date) &&
      h.humidityPct !== null &&
      h.tempC !== null &&
      h.humidityPct >= c.humidityPct &&
      h.tempC >= c.fromC &&
      h.tempC <= c.toC,
  ).length;
}

function fungal(days: readonly Day[], hours: readonly Hour[]): Warning | null {
  const risky = days.filter((d) => humidHours(hours, d.date) >= w.fungal.minHours);
  if (risky.length < w.fungal.minDays) return null;
  return { key: "fungal", from: risky[0].date, to: risky[risky.length - 1].date, values: { days: risky.length } };
}

export type WarningsInput = {
  /** Today and the following days of the forecast (16 in all). */
  forecast: readonly Day[];
  /** Hourly forecast; hours of the next 7 days are used. */
  hours: readonly Hour[];
  /** Whether today is in a rainy season: the dry-spell warning applies only then. */
  inSeason: boolean;
};

export function warningsFor({ forecast, hours, inSeason }: WarningsInput): Warning[] {
  const week = forecast.slice(0, w.days);
  const found = [
    heavyRain(week),
    inSeason ? drySpell(forecast.slice(0, w.drySpell.forecastDays)) : null,
    heat(week),
    cold(week),
    strongWind(week),
    fungal(week, hours),
  ].filter((x): x is Warning => x !== null);
  const rank = (k: WarningKey) => (w.severity as readonly WarningKey[]).indexOf(k);
  return found.sort((a, b) => rank(a.key) - rank(b.key) || a.from.localeCompare(b.from));
}
