// Everything the advice page shows (FP-3.5; spec 2.2, 2.6), worked out from one WeatherBundle, the cell's normals
// and this season's rain so far. Pure: the page loads the data and renders the result.
import { kcFor, type CropKey, type StageKey } from "@/lib/advice/crops";
import { rulesConfig, type SeasonKey } from "@/lib/advice/rules.config";
import { fertiliseRule } from "@/lib/advice/rules/fertilise";
import { harvestRule } from "@/lib/advice/rules/harvest";
import { irrigateRule } from "@/lib/advice/rules/irrigate";
import { plantRule } from "@/lib/advice/rules/plant";
import { sprayRule } from "@/lib/advice/rules/spray";
import type { RuleResult, Status } from "@/lib/advice/rules/types";
import { warningsFor, type Warning } from "@/lib/advice/rules/warnings";
import { addDays, currentSeason, isRainyDay, nextSeason, seasonOnset, type RainDay } from "@/lib/advice/season";
import { soilReadings, type SoilReading } from "@/lib/advice/soil";
import type { Normals } from "@/lib/schemas/normals";
import type { RecentRainDays, WeatherBundle, WeatherDay } from "@/lib/schemas/weather";

/** "YYYY-MM-DDTHH:mm" in Africa/Nairobi, the time zone of the forecast. */
export function nairobiNow(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export type TodayReason = "today.heavyRain" | "today.showers" | "today.fieldAndSpray" | "today.fieldWork";
export type Change = "up" | "down" | "same";
export type WeekStats = { rainMm: number | null; rainyDays: number; maxC: number | null; minC: number | null };

export type SeasonView =
  | {
      kind: "in";
      key: SeasonKey;
      start: string;
      dayIndex: number;
      /** Whether the rain since the season start is known (ADR 0009). */
      known: boolean;
      onsetDate: string | null;
      rainSoFarMm: number | null;
      /** Middle half of 1991–2020 by this day of the season; null until the normals are computed. */
      normal: { p25: number; p50: number; p75: number } | null;
      status: "below" | "normal" | "above" | null;
      /** Right end of the meter, mm. */
      scaleMaxMm: number;
    }
  | { kind: "between"; next: SeasonKey; nextStart: string; usualOnset: string | null };

export type Advice = {
  now: string;
  today: string;
  crop: CropKey;
  stage: StageKey;
  /** Today and the next 6 days. */
  week: { from: string; to: string };
  jobs: {
    plant: RuleResult;
    irrigate: RuleResult;
    spray: RuleResult;
    harvest: RuleResult;
  };
  fertilise: RuleResult;
  warnings: Warning[];
  current: {
    weatherCode: number | null;
    tempC: number | null;
    maxC: number | null;
    minC: number | null;
    rainChancePct: number | null;
    windKmh: number | null;
    sunshineHours: number | null;
    verdict: RuleResult<TodayReason>;
  };
  /** Today and the next 15 days. */
  rain: {
    days: Pick<WeatherDay, "date" | "weatherCode" | "rainMm" | "rainChancePct">[];
    totalMm: number;
    /** The median rain for these dates in 1991–2020, when they all fall in the current season. */
    normalMm: number | null;
  };
  /** Null until the normals (terciles) are computed. */
  soil: { today: SoilReading | null; later: SoilReading | null } | null;
  compare: { last: WeekStats; next: WeekStats; changes: Record<keyof WeekStats, Change> };
  season: SeasonView;
};

export type AdviceInput = {
  bundle: WeatherBundle;
  now: Date;
  crop: CropKey;
  stage: StageKey;
  normals: Normals | null;
  recentRain: RecentRainDays | null;
};

export class TodayMissingError extends Error {
  constructor(today: string) {
    super(`The forecast has no day ${today}`);
    this.name = "TodayMissingError";
  }
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function weekStats(days: readonly WeatherDay[]): WeekStats {
  const nums = (xs: (number | null)[]) => xs.filter((x): x is number => x !== null);
  const rain = nums(days.map((d) => d.rainMm));
  const max = nums(days.map((d) => d.tempMaxC));
  const min = nums(days.map((d) => d.tempMinC));
  return {
    rainMm: rain.length ? round1(rain.reduce((a, b) => a + b, 0)) : null,
    rainyDays: days.filter((d) => isRainyDay(d.rainMm)).length,
    maxC: max.length ? Math.round(Math.max(...max)) : null,
    minC: min.length ? Math.round(Math.min(...min)) : null,
  };
}

export function change(last: number | null, next: number | null, similar: number): Change {
  if (last === null || next === null || Math.abs(next - last) < similar) return "same";
  return next > last ? "up" : "down";
}

/** A contiguous daily rain series from `from` to the last forecast day; unknown days are null. */
export function rainSeries(from: string, bundle: WeatherBundle, recent: RecentRainDays | null): RainDay[] {
  const byDate = new Map<string, number | null>();
  for (const d of recent?.days ?? []) byDate.set(d.date, d.rainMm);
  for (const d of bundle.daily) byDate.set(d.date, d.rainMm); // the bundle is newer
  const last = bundle.daily[bundle.daily.length - 1].date;
  const out: RainDay[] = [];
  for (let date = from; date <= last; date = addDays(date, 1)) out.push({ date, rainMm: byDate.get(date) ?? null });
  return out;
}

/** Below, inside or above the middle half (p25–p75) of 1991–2020. */
export function rangeStatus(value: number, range: { p25: number; p75: number }): "below" | "normal" | "above" {
  return value < range.p25 ? "below" : value > range.p75 ? "above" : "normal";
}

function seasonView(today: string, bundle: WeatherBundle, recent: RecentRainDays | null, normals: Normals | null) {
  const season = currentSeason(today);
  if (!season) {
    const next = nextSeason(today);
    const day = normals?.seasons[next.key].onset.day?.p50;
    return {
      view: { kind: "between", next: next.key, nextStart: next.start, usualOnset: day == null ? null : addDays(next.start, Math.round(day)) },
      plantSeason: null,
    } as const;
  }

  const series = rainSeries(season.start, bundle, recent);
  const upToToday = series.slice(0, season.dayIndex + 1);
  // Known when every day from the season start to yesterday has a value (today may still be falling).
  const known = upToToday.slice(0, -1).every((d) => d.rainMm !== null);
  const onsetDate = known ? seasonOnset(series, season.start, today) : null;
  const rainSoFarMm = known ? round1(upToToday.reduce((sum, d) => sum + (d.rainMm ?? 0), 0)) : null;

  const curve = normals?.seasons[season.key].cumulativeRainMm;
  const at = (xs: number[]) => xs[Math.min(season.dayIndex, xs.length - 1)];
  const normal = curve ? { p25: at(curve.p25), p50: at(curve.p50), p75: at(curve.p75) } : null;
  const status = normal && rainSoFarMm !== null ? rangeStatus(rainSoFarMm, normal) : null;
  const top = Math.max(curve ? curve.p75[curve.p75.length - 1] : 0, rainSoFarMm ?? 0, 100);
  const scaleMaxMm = Math.ceil((top * 1.1) / 100) * 100;

  return {
    view: { kind: "in", key: season.key, start: season.start, dayIndex: season.dayIndex, known, onsetDate, rainSoFarMm, normal, status, scaleMaxMm },
    plantSeason: { key: season.key, onsetDate, onsetKnown: known },
  } as const;
}

/** Median 1991–2020 rain for today..+15 when all 16 days fall in the current season. */
function normalRain(today: string, normals: Normals | null, days: number): number | null {
  const season = currentSeason(today);
  if (!season || !normals) return null;
  const p50 = normals.seasons[season.key].cumulativeRainMm.p50;
  const end = season.dayIndex + days - 1;
  if (end >= p50.length) return null;
  return round1(p50[end] - (season.dayIndex > 0 ? p50[season.dayIndex - 1] : 0));
}

export function buildAdvice({ bundle, now: clock, crop, stage, normals, recentRain }: AdviceInput): Advice {
  const now = nairobiNow(clock);
  const today = now.slice(0, 10);
  const t = bundle.daily.findIndex((d) => d.date === today);
  if (t < 0) throw new TodayMissingError(today);

  const forecast = bundle.daily.slice(t);
  const rainDays: RainDay[] = forecast.map((d) => ({ date: d.date, rainMm: d.rainMm }));
  const soil = normals
    ? (() => {
        const [todayReading, later] = soilReadings(bundle.hourly, [today, addDays(today, 6)], normals.soilMoisture0to28);
        return { today: todayReading, later };
      })()
    : null;
  const soilToday = soil?.today?.state ?? null;
  const { view: season, plantSeason } = seasonView(today, bundle, recentRain, normals);

  const plant = plantRule({ season: plantSeason, nextSeason: nextSeason(today).key, soil: soilToday, forecast: rainDays });
  const irrigate = irrigateRule({ forecast, kc: kcFor(crop, stage) });
  const spray = sprayRule({ hours: bundle.hourly, now });
  const harvest = harvestRule({ forecast: rainDays });
  const fertilise = fertiliseRule({ hours: bundle.hourly, now, soil: soilToday });
  const warnings = warningsFor({ forecast, hours: bundle.hourly, inSeason: season.kind === "in" });

  const d0 = forecast[0];
  const verdict = ((): RuleResult<TodayReason> => {
    const mm = d0.rainMm ?? 0;
    const values = { mm };
    if (mm >= rulesConfig.plant.heavyRainDayMm) return { status: "avoid", reasonKey: "today.heavyRain", values };
    if (isRainyDay(d0.rainMm)) return { status: "caution", reasonKey: "today.showers", values };
    const sprayToday = (spray.values.goodDates as string[]).includes(today);
    return { status: "good" as Status, reasonKey: sprayToday ? "today.fieldAndSpray" : "today.fieldWork", values };
  })();

  const next16 = forecast.slice(0, 16);
  const last = weekStats(bundle.daily.slice(Math.max(0, t - 7), t));
  const next = weekStats(forecast.slice(0, 7));
  const c = rulesConfig.compare;

  return {
    now,
    today,
    crop,
    stage,
    week: { from: today, to: addDays(today, 6) },
    jobs: { plant, irrigate, spray, harvest },
    fertilise,
    warnings,
    current: {
      weatherCode: bundle.current.weatherCode ?? d0.weatherCode,
      tempC: bundle.current.tempC,
      maxC: d0.tempMaxC,
      minC: d0.tempMinC,
      rainChancePct: d0.rainChancePct,
      windKmh: bundle.current.windKmh,
      sunshineHours: d0.sunshineHours,
      verdict,
    },
    rain: {
      days: next16.map(({ date, weatherCode, rainMm, rainChancePct }) => ({ date, weatherCode, rainMm, rainChancePct })),
      totalMm: round1(next16.reduce((sum, d) => sum + (d.rainMm ?? 0), 0)),
      normalMm: next16.length === 16 ? normalRain(today, normals, 16) : null,
    },
    soil,
    compare: {
      last,
      next,
      changes: {
        rainMm: change(last.rainMm, next.rainMm, c.similarRainMm),
        rainyDays: change(last.rainyDays, next.rainyDays, c.similarRainyDays),
        maxC: change(last.maxC, next.maxC, c.similarTempC),
        minC: change(last.minC, next.minC, c.similarTempC),
      },
    },
    season,
  };
}
