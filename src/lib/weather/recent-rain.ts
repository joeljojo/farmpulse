// This season's rain so far (FP-3.5, ADR 0009): the last 92 days of daily rain per grid cell, cached in Firestore
// recentRain/{cellId} for 12 hours. The WeatherBundle's own 7 past days cover the most recent days, so an older copy
// (up to 6 days) is still complete once merged with it. Never throws: without it the season is "not known".
import "server-only";

import { parseCellId } from "@/lib/advice/grid";
import { isFresh, readCache, writeCache, type CacheEntry } from "@/lib/firebase/cache";
import { recentRain, type Cell } from "@/lib/integrations/open-meteo";
import { recentRainSchema, type RecentRainDays } from "@/lib/schemas/weather";

export const RECENT_RAIN_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const RECENT_RAIN_STALE_MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000;

export type RecentRainDeps = {
  read: (cellId: string, now: Date) => Promise<CacheEntry<RecentRainDays> | null>;
  write: (cellId: string, data: RecentRainDays, fetchedAt: Date) => Promise<void>;
  fetchRecent: (cell: Cell) => Promise<RecentRainDays>;
  now: () => Date;
};

const defaultDeps: RecentRainDeps = {
  read: (id, now) => readCache("recentRain", id, recentRainSchema, { now }),
  write: (id, data, fetchedAt) => writeCache("recentRain", id, data, { fetchedAt }),
  fetchRecent: (cell) => recentRain(cell, { init: { next: { revalidate: RECENT_RAIN_MAX_AGE_MS / 1000 } } }),
  now: () => new Date(),
};

const inFlight = new Map<string, Promise<RecentRainDays | null>>();

const message = (error: unknown) => (error instanceof Error ? error.message : error);

async function load(id: string, cell: Cell, deps: RecentRainDeps): Promise<RecentRainDays | null> {
  let cached: CacheEntry<RecentRainDays> | null = null;
  try {
    cached = await deps.read(id, deps.now());
  } catch (error) {
    console.warn(`recentRain/${id}: cache read failed`, message(error));
  }
  if (cached && isFresh(cached, RECENT_RAIN_MAX_AGE_MS)) return cached.data;
  try {
    const now = deps.now();
    const data = await deps.fetchRecent(cell);
    try {
      await deps.write(id, data, now);
    } catch (error) {
      console.warn(`recentRain/${id}: cache write failed`, message(error));
    }
    return data;
  } catch (error) {
    if (cached && isFresh(cached, RECENT_RAIN_STALE_MAX_AGE_MS)) return cached.data;
    console.error(`recentRain/${id}: unavailable`, message(error));
    return null;
  }
}

/** The last 92 days of rain for a cell id such as "-0.9_36.8", or null when it cannot be had. */
export async function getRecentRain(id: string, overrides: Partial<RecentRainDeps> = {}): Promise<RecentRainDays | null> {
  const deps = { ...defaultDeps, ...overrides };
  const cell = parseCellId(id);
  if (!cell) return null;
  const pending = inFlight.get(id);
  if (pending) return pending;
  const request = load(id, cell, deps).finally(() => inFlight.delete(id));
  inFlight.set(id, request);
  return request;
}
