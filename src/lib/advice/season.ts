// Season arithmetic shared by the 1991–2020 normals (FP-2.3) and the live season page (Phase 4).
// Pure functions over a contiguous daily rain series; thresholds come from rules.config.ts.
import { rulesConfig, type SeasonKey } from "@/lib/advice/rules.config";

/** One day of rain. null means unknown (missing data), which is never counted as dry or as rain. */
export type RainDay = { date: string; rainMm: number | null };

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" plus n days, in calendar terms (no time zone involved). */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b ("YYYY-MM-DD"). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** First day of a season in a given year, e.g. long rains 2026 → "2026-03-01". */
export function seasonStart(key: SeasonKey, year: number): string {
  const { startMonth, startDay } = rulesConfig.seasons[key];
  return `${year}-${String(startMonth).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`;
}

export const isDryDay = (mm: number | null) => mm !== null && mm < rulesConfig.dryDayMm;
export const isRainyDay = (mm: number | null) => mm !== null && mm >= rulesConfig.dryDayMm;

/** Longest run of dry days in days[from..to] (inclusive, clipped to the series). Unknown days end a run. */
export function longestDrySpell(days: readonly RainDay[], from = 0, to = days.length - 1): number {
  let longest = 0;
  let run = 0;
  for (let i = Math.max(0, from); i <= Math.min(to, days.length - 1); i++) {
    run = isDryDay(days[i].rainMm) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * Onset (spec 2.6): the first index i in [from, to] where days i..i+2 bring at least 20 mm and days i+1..i+30
 * hold no dry spell of 10 days or more. Returns null if the rains did not start in that range. A window that runs
 * past the series or has missing days does not count; the 30-day check uses the days available.
 */
export function findOnset(days: readonly RainDay[], from: number, to: number): number | null {
  const { windowDays, minRainMm, drySpellDays, lookaheadDays } = rulesConfig.onset;
  for (let i = Math.max(0, from); i <= to && i + windowDays - 1 < days.length; i++) {
    let total = 0;
    let known = true;
    for (let k = 0; k < windowDays; k++) {
      const mm = days[i + k].rainMm;
      if (mm === null) known = false;
      else total += mm;
    }
    if (!known || total < minRainMm) continue;
    if (longestDrySpell(days, i + 1, i + lookaheadDays) < drySpellDays) return i;
  }
  return null;
}

/** Percentile with linear interpolation between closest ranks (the common "type 7"). values must be sorted. */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new RangeError("percentile of an empty list");
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
