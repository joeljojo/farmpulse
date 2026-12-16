// The season page (FP-4.2; spec 2.2 "Season", FR-FP-08): this season against the 1991–2020 normals at this spot.
// In a season: when the rains started, rain so far, the longest dry spell so far, the cumulative rain against the
// normal band, rainy days per month and the planting windows. Between seasons: the next season's band and usual onset.
// Pure: the page loads the bundle, the normals and the season's rain (ADR 0009) and renders the result.
import { nairobiNow, rainSeries, rangeStatus } from "@/lib/advice/advice";
import { CROP_KEYS, seasonLengthDays, type CropKey } from "@/lib/advice/crops";
import { rulesConfig, type SeasonKey } from "@/lib/advice/rules.config";
import {
  addDays,
  currentSeason,
  daysBetween,
  isRainyDay,
  longestDrySpell,
  nextSeason,
  seasonOnset,
  type RainDay,
} from "@/lib/advice/season";
import type { Normals, SeasonNormals } from "@/lib/schemas/normals";
import type { RecentRainDays, WeatherBundle } from "@/lib/schemas/weather";

export type Range3 = { p25: number; p50: number; p75: number };
export type RangeStatus = "below" | "normal" | "above";
export type OnsetStatus = "early" | "normal" | "late" | "notYet" | "lateNotYet";
export type SpellStatus = "shorter" | "normal" | "longer";

export type MonthRainyDays = {
  /** 1–12 */
  month: number;
  year: number;
  /** Rainy days (≥ 1 mm) so far plus the forecast days in the month; null when not known. */
  observed: number | null;
  /** The month is not over: the count includes forecast days or stops where the forecast ends. */
  partial: boolean;
  /** Median rainy days in this month, 1991–2020. */
  normal: number;
};

export type PlantingWindow = { crop: Exclude<CropKey, "any">; days: number };

export type SeasonOutlook = {
  today: string;
  phase: "in" | "between";
  /** The season shown: the current one, or the next one between seasons. */
  season: { key: SeasonKey; year: number; start: string; end: string; lengthDays: number };
  /** Day of the season today (0 = first day); null between seasons. */
  dayIndex: number | null;
  /** Whether every day from the season start to yesterday has a rain value (ADR 0009). */
  known: boolean;
  /** Null until the cell's normals are computed. */
  band: SeasonNormals["cumulativeRainMm"] | null;
  /** This season's rain added up, one value per day from the season start to today. Empty between seasons. */
  observed: number[];
  /** Rain forecast for the 7 days after today. */
  next7Mm: number | null;
  onset: { date: string | null; usual: { from: string; mid: string; to: string } | null; status: OnsetStatus | null };
  rainSoFar: { mm: number | null; normal: Range3 | null; status: RangeStatus | null };
  drySpell: { days: number | null; usual: Range3 | null; status: SpellStatus | null };
  rainyDays: MonthRainyDays[];
  windows: { season: SeasonKey; year: number; usual: { from: string; to: string } | null; crops: PlantingWindow[] };
};

export class SeasonTodayMissingError extends Error {
  constructor(today: string) {
    super(`The forecast has no day ${today}`);
    this.name = "SeasonTodayMissingError";
  }
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function usualOnset(start: string, normals: Normals | null, key: SeasonKey) {
  const day = normals?.seasons[key].onset.day;
  if (!day) return null;
  return {
    from: addDays(start, Math.round(day.p25)),
    mid: addDays(start, Math.round(day.p50)),
    to: addDays(start, Math.round(day.p75)),
  };
}

function seasonEnd(key: SeasonKey, start: string) {
  return addDays(start, rulesConfig.seasons[key].lengthDays - 1);
}

/** Calendar months a season covers, in order. */
function seasonMonths(start: string, end: string): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  while (`${y}-${String(m).padStart(2, "0")}` <= end.slice(0, 7)) {
    out.push({ year: y, month: m });
    m = m === 12 ? 1 : m + 1;
    if (m === 1) y++;
  }
  return out;
}

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

function rainyDaysByMonth(series: RainDay[], start: string, end: string, today: string, normals: Normals | null) {
  if (!normals) return [];
  const last = series.length ? series[series.length - 1].date : today;
  return seasonMonths(start, end).map(({ year, month }): MonthRainyDays => {
    const key = monthKey(year, month);
    const days = series.filter((d) => d.date.startsWith(key) && d.date <= end);
    const pastUnknown = days.some((d) => d.date < today && d.rainMm === null);
    const monthEnd = addDays(`${monthKey(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1)}-01`, -1);
    return {
      year,
      month,
      observed: days.length === 0 || pastUnknown ? null : days.filter((d) => isRainyDay(d.rainMm)).length,
      partial: monthEnd > today || monthEnd > last,
      normal: Math.round(normals.rainyDaysPerMonth[month - 1].p50),
    };
  });
}

/** Planting windows: the current season until its usual onset has passed, then the next one. */
function plantingWindows(today: string, normals: Normals | null) {
  const now = currentSeason(today);
  let target: { key: SeasonKey; start: string } = nextSeason(today);
  if (now) {
    const usual = usualOnset(now.start, normals, now.key);
    if (!usual || today <= usual.to) target = { key: now.key, start: now.start };
  }
  const usual = usualOnset(target.start, normals, target.key);
  return {
    season: target.key,
    year: Number(target.start.slice(0, 4)),
    usual: usual && { from: usual.from, to: usual.to },
    crops: CROP_KEYS.filter((c): c is Exclude<CropKey, "any"> => c !== "any").map((crop) => ({
      crop,
      days: seasonLengthDays(crop) ?? 0,
    })),
  };
}

export type OutlookInput = {
  bundle: WeatherBundle;
  now: Date;
  normals: Normals | null;
  recentRain: RecentRainDays | null;
};

export function buildOutlook({ bundle, now: clock, normals, recentRain }: OutlookInput): SeasonOutlook {
  const today = nairobiNow(clock).slice(0, 10);
  const t = bundle.daily.findIndex((d) => d.date === today);
  if (t < 0) throw new SeasonTodayMissingError(today);
  const nextWeek = bundle.daily.slice(t + 1, t + 8).map((d) => d.rainMm);
  const next7Mm =
    nextWeek.length === 7 && nextWeek.every((v): v is number => v !== null) ? round1(nextWeek.reduce((a, b) => a + b, 0)) : null;
  const windows = plantingWindows(today, normals);

  const current = currentSeason(today);
  if (!current) {
    const next = nextSeason(today);
    const sn = normals?.seasons[next.key];
    const end = seasonEnd(next.key, next.start);
    const total = sn && {
      p25: sn.cumulativeRainMm.p25.at(-1)!,
      p50: sn.cumulativeRainMm.p50.at(-1)!,
      p75: sn.cumulativeRainMm.p75.at(-1)!,
    };
    return {
      today,
      phase: "between",
      season: { key: next.key, year: Number(next.start.slice(0, 4)), start: next.start, end, lengthDays: rulesConfig.seasons[next.key].lengthDays },
      dayIndex: null,
      known: false,
      band: sn?.cumulativeRainMm ?? null,
      observed: [],
      next7Mm,
      onset: { date: null, usual: usualOnset(next.start, normals, next.key), status: null },
      rainSoFar: { mm: null, normal: total ?? null, status: null },
      drySpell: { days: null, usual: sn?.longestDrySpellDays ?? null, status: null },
      rainyDays: [],
      windows,
    };
  }

  const { key, start, dayIndex } = current;
  const end = seasonEnd(key, start);
  const sn = normals?.seasons[key] ?? null;
  const series = rainSeries(start, bundle, recentRain);
  const upToToday = series.slice(0, dayIndex + 1);
  const known = upToToday.slice(0, -1).every((d) => d.rainMm !== null);

  const observed: number[] = [];
  if (known) {
    let sum = 0;
    for (const d of upToToday) observed.push(round1((sum += d.rainMm ?? 0)));
  }
  const mm = known ? observed[observed.length - 1] : null;

  const curve = sn?.cumulativeRainMm;
  const at = (xs: number[]) => xs[Math.min(dayIndex, xs.length - 1)];
  const normal = curve ? { p25: at(curve.p25), p50: at(curve.p50), p75: at(curve.p75) } : null;

  const usual = usualOnset(start, normals, key);
  const onsetDate = known ? seasonOnset(series, start, today) : null;
  const onsetDay = sn?.onset.day;
  const onsetStatus: OnsetStatus | null = !known
    ? null
    : onsetDate
      ? onsetDay
        ? (({ below: "early", normal: "normal", above: "late" }) as const)[rangeStatus(daysBetween(start, onsetDate), onsetDay)]
        : null
      : onsetDay && dayIndex > onsetDay.p75
        ? "lateNotYet"
        : "notYet";

  // Completed days only: today's rain may still be falling.
  const spell = known ? longestDrySpell(upToToday, 0, dayIndex - 1) : null;
  const usualSpell = sn?.longestDrySpellDays ?? null;
  const spellStatus: SpellStatus | null =
    spell !== null && usualSpell
      ? (({ below: "shorter", normal: "normal", above: "longer" }) as const)[rangeStatus(spell, usualSpell)]
      : null;

  return {
    today,
    phase: "in",
    season: { key, year: Number(start.slice(0, 4)), start, end, lengthDays: rulesConfig.seasons[key].lengthDays },
    dayIndex,
    known,
    band: curve ?? null,
    observed,
    next7Mm,
    onset: { date: onsetDate, usual, status: onsetStatus },
    rainSoFar: { mm, normal, status: normal && mm !== null ? rangeStatus(mm, normal) : null },
    drySpell: { days: spell, usual: usualSpell, status: spellStatus },
    rainyDays: rainyDaysByMonth(series, start, end, today, normals),
    windows,
  };
}
