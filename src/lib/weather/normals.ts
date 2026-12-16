// 1991–2020 normals per grid cell (FP-2.3): computed once from the Open-Meteo archive, kept in normals/{cellId}
// forever (CLAUDE.md rule 6). The season page (Phase 4) and soil wetness (FP-3.4) read them.
import "server-only";

import { parseCellId } from "@/lib/advice/grid";
import { rulesConfig, type SeasonKey } from "@/lib/advice/rules.config";
import {
  addDays,
  daysBetween,
  findOnset,
  isRainyDay,
  longestDrySpell,
  percentile,
  seasonStart,
} from "@/lib/advice/season";
import { readCache, writeCache } from "@/lib/firebase/cache";
import { archive, type Archive, type Cell } from "@/lib/integrations/open-meteo";
import { NORMALS_VERSION, normalsSchema, type Normals, type SeasonNormals } from "@/lib/schemas/normals";
import { InvalidCellError } from "@/lib/weather/get-weather";

const round = (v: number, places = 1) => Number(v.toFixed(places));
const sortNum = (values: number[]) => [...values].sort((a, b) => a - b);
const quartiles = (values: number[], places = 1) => {
  const s = sortNum(values);
  return { p25: round(percentile(s, 0.25), places), p50: round(percentile(s, 0.5), places), p75: round(percentile(s, 0.75), places) };
};

function seasonNormals(days: Archive["days"], key: SeasonKey, years: number[]): SeasonNormals {
  const { lengthDays } = rulesConfig.seasons[key];
  const first = days[0].date;
  const curves: number[][] = [];
  const onsets: { year: number; date: string | null; day: number | null }[] = [];
  const drySpells: number[] = [];

  for (const year of years) {
    const from = daysBetween(first, seasonStart(key, year));
    const to = from + lengthDays - 1;
    if (from < 0 || to >= days.length) continue;

    let total = 0;
    curves.push(days.slice(from, to + 1).map((d) => (total += d.rainMm ?? 0)));
    const onset = findOnset(days, from, to);
    onsets.push({ year, date: onset === null ? null : days[onset].date, day: onset === null ? null : onset - from });
    drySpells.push(longestDrySpell(days, from, to));
  }
  if (curves.length === 0) throw new RangeError(`No complete ${key} season in the archive`);

  const byDay = Array.from({ length: lengthDays }, (_, i) => sortNum(curves.map((c) => c[i])));
  const onsetDays = onsets.flatMap((o) => (o.day === null ? [] : [o.day]));
  const start = seasonStart(key, 2000).slice(5);

  return {
    start,
    lengthDays,
    cumulativeRainMm: {
      p25: byDay.map((v) => round(percentile(v, 0.25))),
      p50: byDay.map((v) => round(percentile(v, 0.5))),
      p75: byDay.map((v) => round(percentile(v, 0.75))),
    },
    onset: {
      byYear: onsets.map(({ year, date }) => ({ year, date })),
      day: onsetDays.length >= 3 ? quartiles(onsetDays) : null,
    },
    longestDrySpellDays: quartiles(drySpells),
  };
}

/** Normals from a 1991–2020 archive. Pure; throws if the archive has gaps in its dates. */
export function computeNormals(cellId: string, data: Archive, computedAt: Date): Normals {
  const { days } = data;
  if (days.length === 0) throw new RangeError("Empty archive");
  days.forEach((d, i) => {
    if (d.date !== addDays(days[0].date, i)) throw new RangeError(`Archive dates are not contiguous at ${d.date}`);
  });

  const firstYear = Number(days[0].date.slice(0, 4));
  const lastYear = Number(days.at(-1)!.date.slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);

  // Rainy days per calendar month, for each complete year.
  const counts = new Map<string, number>(); // "YYYY-MM" → rainy days
  for (const d of days) {
    const ym = d.date.slice(0, 7);
    counts.set(ym, (counts.get(ym) ?? 0) + (isRainyDay(d.rainMm) ? 1 : 0));
  }
  const rainyDaysPerMonth = Array.from({ length: 12 }, (_, m) => {
    const perYear = years.flatMap((y) => counts.get(`${y}-${String(m + 1).padStart(2, "0")}`) ?? []);
    const mean = perYear.reduce((a, b) => a + b, 0) / perYear.length;
    return { mean: round(mean), ...quartiles(perYear) };
  });

  const soil = sortNum(days.flatMap((d) => (d.soilMoisture0to28 === null ? [] : [d.soilMoisture0to28])));
  if (soil.length === 0) throw new RangeError("Archive has no soil moisture");

  return normalsSchema.parse({
    version: NORMALS_VERSION,
    cellId,
    gridPoint: data.gridPoint,
    period: { start: days[0].date, end: days.at(-1)!.date, years: years.length },
    model: "open-meteo/archive",
    computedAt: computedAt.toISOString(),
    seasons: { long: seasonNormals(days, "long", years), short: seasonNormals(days, "short", years) },
    rainyDaysPerMonth,
    soilMoisture0to28: {
      min: round(soil[0], 3),
      p33: round(percentile(soil, 1 / 3), 3),
      p67: round(percentile(soil, 2 / 3), 3),
      max: round(soil.at(-1)!, 3),
    },
  });
}

export type NormalsResult = { normals: Normals; source: "cache" | "upstream" };

export type NormalsDeps = {
  read: (cellId: string) => Promise<Normals | null>;
  write: (cellId: string, normals: Normals) => Promise<void>;
  fetchArchive: (cell: Cell) => Promise<Archive>;
  now: () => Date;
};

const defaultDeps: NormalsDeps = {
  read: async (id) => (await readCache("normals", id, normalsSchema))?.data ?? null,
  write: (id, normals) => writeCache("normals", id, normals),
  fetchArchive: (cell) => archive(cell),
  now: () => new Date(),
};

const inFlight = new Map<string, Promise<NormalsResult>>();

async function load(id: string, cell: Cell, deps: NormalsDeps): Promise<NormalsResult> {
  try {
    const cached = await deps.read(id);
    if (cached) return { normals: cached, source: "cache" };
  } catch (error) {
    console.warn(`normals/${id}: cache read failed`, error instanceof Error ? error.message : error);
  }
  const normals = computeNormals(id, await deps.fetchArchive(cell), deps.now());
  try {
    await deps.write(id, normals);
  } catch (error) {
    console.warn(`normals/${id}: cache write failed`, error instanceof Error ? error.message : error);
  }
  return { normals, source: "upstream" };
}

/**
 * Normals for a cell id such as "-0.9_36.8": from Firestore if computed before (they never expire, unless
 * NORMALS_VERSION changes), otherwise from the 1991–2020 archive. Parallel requests for a cell share one load.
 */
export async function getNormals(id: string, overrides: Partial<NormalsDeps> = {}): Promise<NormalsResult> {
  const deps = { ...defaultDeps, ...overrides };
  const cell = parseCellId(id);
  if (!cell) throw new InvalidCellError(id);

  const pending = inFlight.get(id);
  if (pending) return pending;
  const request = load(id, cell, deps).finally(() => inFlight.delete(id));
  inFlight.set(id, request);
  return request;
}


/**
 * Normals only if they are already in Firestore: the advice page never waits for the slow first computation.
 * Returns null on a miss or a read error.
 */
export async function peekNormals(id: string, overrides: Partial<NormalsDeps> = {}): Promise<Normals | null> {
  const deps = { ...defaultDeps, ...overrides };
  if (!parseCellId(id)) return null;
  try {
    return await deps.read(id);
  } catch (error) {
    console.warn(`normals/${id}: cache read failed`, error instanceof Error ? error.message : error);
    return null;
  }
}
