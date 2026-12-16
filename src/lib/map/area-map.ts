// The county rain map's data (FP-4.3): one batched Open-Meteo call for the 47 county label points, added up over the
// next 7 and 16 days, ranked, and stored in Firestore areaMaps/latest. The map page reads that one document.
import "server-only";

import { loadBoundaries } from "@/lib/advice/boundaries";
import { roundToGrid } from "@/lib/advice/grid";
import { isFresh, readCache, writeCache, type CacheEntry } from "@/lib/firebase/cache";
import { countyRain, type Cell, type RecentRain } from "@/lib/integrations/open-meteo";
import { areaMapSchema, type AreaMap, type CountyRain, type JobRun } from "@/lib/schemas/area-map";

export const AREA_MAP_ID = "latest";
/** The cron job runs once a day; a record older than this is rebuilt on the next visit. */
export const AREA_MAP_MAX_AGE_MS = 26 * 60 * 60 * 1000;
/** When Open-Meteo is down, an older record is still shown (the page says how old it is). */
export const AREA_MAP_STALE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export { PERIODS, type Period } from "@/lib/map/area-map-types";

export type CountyPoint = { slug: string; name: string } & Cell;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Total of the first n days, or null when any of them is missing. */
function total(days: RecentRain["days"], n: number): number | null {
  const first = days.slice(0, n);
  if (first.length < n || first.some((d) => d.rainMm === null)) return null;
  return round1(first.reduce((sum, d) => sum + (d.rainMm ?? 0), 0));
}

/** Competition ranks, 1 = wettest; ties share a rank; unknown values have none. */
function ranks(values: (number | null)[]): (number | null)[] {
  return values.map((v) => (v === null ? null : 1 + values.filter((w) => w !== null && w > v).length));
}

export function buildAreaMap(points: readonly CountyPoint[], answers: readonly RecentRain[]): AreaMap {
  const days = answers[0]?.days ?? [];
  if (!days.length) throw new Error("Open-Meteo sent no days");
  const r7 = answers.map((a) => total(a.days, 7));
  const r16 = answers.map((a) => total(a.days, 16));
  const rank7 = ranks(r7);
  const rank16 = ranks(r16);
  return {
    from: days[0].date,
    to: days[days.length - 1].date,
    model: "open-meteo/forecast",
    counties: points.map(
      (p, i): CountyRain => ({
        slug: p.slug,
        name: p.name,
        lat: p.lat,
        lon: p.lon,
        rain7Mm: r7[i],
        rain16Mm: r16[i],
        rank7: rank7[i],
        rank16: rank16[i],
      }),
    ),
  };
}

/** The 47 county label points (inside each county), rounded to the 0.1° grid. */
export async function countyPoints(): Promise<CountyPoint[]> {
  const { index } = await loadBoundaries();
  return index.counties.map((c) => ({ slug: c.slug, name: c.name, lat: roundToGrid(c.lat), lon: roundToGrid(c.lon) }));
}

export type AreaMapDeps = {
  read: (now: Date) => Promise<CacheEntry<AreaMap> | null>;
  write: (map: AreaMap, fetchedAt: Date) => Promise<void>;
  points: () => Promise<CountyPoint[]>;
  fetchRain: (points: CountyPoint[]) => Promise<RecentRain[]>;
  logRun: (id: string, run: JobRun) => Promise<void>;
  now: () => Date;
};

const defaultDeps: AreaMapDeps = {
  read: (now) => readCache("areaMaps", AREA_MAP_ID, areaMapSchema, { now }),
  write: (map, fetchedAt) => writeCache("areaMaps", AREA_MAP_ID, map, { fetchedAt }),
  points: countyPoints,
  fetchRain: (points) => countyRain(points),
  logRun: (id, run) => writeCache("jobRuns", id, run),
  now: () => new Date(),
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Fetches, builds and stores a new map. Throws when Open-Meteo or Firestore fails. */
export async function refreshAreaMap(overrides: Partial<AreaMapDeps> = {}): Promise<{ map: AreaMap; fetchedAt: Date }> {
  const deps = { ...defaultDeps, ...overrides };
  const points = await deps.points();
  const fetchedAt = deps.now();
  const map = buildAreaMap(points, await deps.fetchRain(points));
  await deps.write(map, fetchedAt);
  return { map, fetchedAt };
}

/** The cron job: refresh the map and log the run in jobRuns. Never throws. */
export async function runAreaMapJob(overrides: Partial<AreaMapDeps> = {}): Promise<JobRun> {
  const deps = { ...defaultDeps, ...overrides };
  const started = deps.now();
  let run: JobRun;
  try {
    const { map } = await refreshAreaMap(deps);
    const known = map.counties.filter((c) => c.rain16Mm !== null).length;
    run = {
      job: "area-map",
      ok: true,
      startedAt: started.toISOString(),
      durationMs: Math.max(0, deps.now().getTime() - started.getTime()),
      detail: `${known} of ${map.counties.length} counties, ${map.from} to ${map.to}`,
    };
  } catch (error) {
    run = {
      job: "area-map",
      ok: false,
      startedAt: started.toISOString(),
      durationMs: Math.max(0, deps.now().getTime() - started.getTime()),
      detail: message(error),
    };
  }
  try {
    await deps.logRun(`area-map_${started.toISOString()}`, run);
  } catch (error) {
    console.error("jobRuns: log failed", message(error));
  }
  if (!run.ok) console.error("cron area-map failed:", run.detail);
  return run;
}

export type AreaMapResult = { map: AreaMap; fetchedAt: Date; ageMs: number; source: "cache" | "upstream" | "stale" };

const inFlight: { current?: Promise<AreaMapResult | null> } = {};

/**
 * The map for the page: one Firestore read when the record is fresh (the usual case). A missing or too old record is
 * rebuilt on demand (cron missed); if that fails, an older record is still shown. Null when there is nothing to show.
 */
export async function getAreaMap(overrides: Partial<AreaMapDeps> = {}): Promise<AreaMapResult | null> {
  const deps = { ...defaultDeps, ...overrides };
  let cached: CacheEntry<AreaMap> | null = null;
  try {
    cached = await deps.read(deps.now());
  } catch (error) {
    console.warn("areaMaps/latest: read failed", message(error));
  }
  const fromCache = (entry: CacheEntry<AreaMap>, source: "cache" | "stale"): AreaMapResult => ({
    map: entry.data,
    fetchedAt: entry.fetchedAt,
    ageMs: entry.ageMs,
    source,
  });
  if (cached && isFresh(cached, AREA_MAP_MAX_AGE_MS)) return fromCache(cached, "cache");

  inFlight.current ??= (async () => {
    try {
      const { map, fetchedAt } = await refreshAreaMap(deps);
      return { map, fetchedAt, ageMs: 0, source: "upstream" as const };
    } catch (error) {
      console.error("areaMaps/latest: rebuild failed", message(error));
      if (cached && isFresh(cached, AREA_MAP_STALE_MAX_AGE_MS)) return fromCache(cached, "stale");
      return null;
    }
  })().finally(() => {
    inFlight.current = undefined;
  });
  return inFlight.current;
}
