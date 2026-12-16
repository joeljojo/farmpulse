// Cache-first weather for one grid cell (spec 2.7, FP-2.2): Firestore weatherCells/{cellId}, refreshed when older
// than 3 h. Parallel requests for the same cell share one upstream fetch (single-flight, per server instance).
import "server-only";

import { parseCellId } from "@/lib/advice/grid";
import { isFresh, readCache, writeCache, type CacheEntry } from "@/lib/firebase/cache";
import { forecast, type Cell } from "@/lib/integrations/open-meteo";
import { weatherBundleSchema, type WeatherBundle } from "@/lib/schemas/weather";

/** Spec 2.7 / CLAUDE.md rule 6: weather is fresh for 3 h per grid cell. */
export const WEATHER_MAX_AGE_MS = 3 * 60 * 60 * 1000;
/**
 * FP-2.5: when Open-Meteo fails, a cached copy up to this old is served with an "updated X hours ago" banner.
 * Older than that, its forecast has mostly passed, so the page shows the error card instead.
 */
export const WEATHER_STALE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
/** The same lifetime for Next.js's fetch cache, in seconds (FP-2.2). */
export const WEATHER_REVALIDATE_S = WEATHER_MAX_AGE_MS / 1000;

export type WeatherResult = {
  bundle: WeatherBundle;
  fetchedAt: Date;
  ageMs: number;
  /**
   * "cache": a fresh Firestore copy; "upstream": fetched from Open-Meteo for this request; "stale": Open-Meteo
   * failed, so this is an older copy (FP-2.5) and the page says how old.
   */
  source: "cache" | "upstream" | "stale";
};

export type WeatherDeps = {
  read: (cellId: string, now: Date) => Promise<CacheEntry<WeatherBundle> | null>;
  write: (cellId: string, bundle: WeatherBundle, fetchedAt: Date) => Promise<void>;
  fetchForecast: (cell: Cell, now: Date) => Promise<WeatherBundle>;
  now: () => Date;
};

const defaultDeps: WeatherDeps = {
  read: (id, now) => readCache("weatherCells", id, weatherBundleSchema, { now }),
  write: (id, bundle, fetchedAt) => writeCache("weatherCells", id, bundle, { fetchedAt }),
  fetchForecast: (cell, now) =>
    // Next.js fetch cache as well (FP-2.2): 10800 s, the same 3 h.
    forecast(cell, { now, init: { next: { revalidate: WEATHER_REVALIDATE_S } } }),
  now: () => new Date(),
};

export class InvalidCellError extends Error {
  constructor(id: string) {
    super(`Not a grid cell id: ${JSON.stringify(id).slice(0, 40)}`);
    this.name = "InvalidCellError";
  }
}

const inFlight = new Map<string, Promise<WeatherResult>>();

async function refresh(id: string, cell: Cell, deps: WeatherDeps): Promise<WeatherResult> {
  const now = deps.now();
  const bundle = await deps.fetchForecast(cell, now);
  try {
    await deps.write(id, bundle, now);
  } catch (error) {
    // The visitor still gets fresh weather; the next request simply fetches again.
    console.warn(`weatherCells/${id}: cache write failed`, error instanceof Error ? error.message : error);
  }
  return { bundle, fetchedAt: now, ageMs: 0, source: "upstream" };
}

async function load(id: string, cell: Cell, deps: WeatherDeps): Promise<WeatherResult> {
  let cached: CacheEntry<WeatherBundle> | null = null;
  try {
    cached = await deps.read(id, deps.now());
  } catch (error) {
    // Firestore unavailable: fall through to Open-Meteo rather than fail the page.
    console.warn(`weatherCells/${id}: cache read failed`, error instanceof Error ? error.message : error);
  }
  if (cached && isFresh(cached, WEATHER_MAX_AGE_MS)) {
    return { bundle: cached.data, fetchedAt: cached.fetchedAt, ageMs: cached.ageMs, source: "cache" };
  }
  try {
    return await refresh(id, cell, deps);
  } catch (error) {
    if (!cached || !isFresh(cached, WEATHER_STALE_MAX_AGE_MS)) throw error;
    console.warn(`weatherCells/${id}: refresh failed, serving a copy ${Math.round(cached.ageMs / 60000)} min old`,
      error instanceof Error ? error.message : error);
    return { bundle: cached.data, fetchedAt: cached.fetchedAt, ageMs: cached.ageMs, source: "stale" };
  }
}

/**
 * Weather for a cell id such as "-0.9_36.8". Serves the Firestore copy while it is younger than 3 h; otherwise
 * fetches, stores and returns a new bundle. Requests for the same cell that arrive while one is loading share
 * its result. If Open-Meteo fails, serves a copy up to 3 days old as "stale" (FP-2.5). Throws InvalidCellError for a
 * bad id, and UpstreamError (or a ZodError) when the fetch fails and there is no usable copy.
 */
export async function getWeather(id: string, overrides: Partial<WeatherDeps> = {}): Promise<WeatherResult> {
  const deps = { ...defaultDeps, ...overrides };
  const cell = parseCellId(id);
  if (!cell) throw new InvalidCellError(id);

  const pending = inFlight.get(id);
  if (pending) return pending;
  const request = load(id, cell, deps).finally(() => inFlight.delete(id));
  inFlight.set(id, request);
  return request;
}
