// Open-Meteo geocoding adapter (spec 2.5): towns and villages in Kenya for the search box (FP-1.3).
// Not a prefix search (ADR 0001 §7), so it only supplements the bundled sub-county index.
import "server-only";

import { z } from "zod";
import { fetchJson, type FetchJsonOptions } from "@/lib/integrations/http";

const BASE = "https://geocoding-api.open-meteo.com/v1/search";

/** Cache lifetime per query (spec 2.5: 30 days). The CDN caches /api/places for the same time. */
export const GEOCODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const responseSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

export type GeocodedPlace = { id: number; name: string; lat: number; lon: number; admin1?: string };

type Entry = { at: number; places: GeocodedPlace[] };
const cache = new Map<string, Entry>();

/** For tests. */
export function clearGeocodeCache() {
  cache.clear();
}

export type GeocodeOptions = Pick<FetchJsonOptions, "fetchImpl" | "timeoutMs" | "retries" | "backoffMs"> & {
  now?: number;
};

/**
 * Places in Kenya whose name matches `query`, in Open-Meteo's order (by relevance and population).
 * Coordinates are as published; callers round them to the grid. Throws on upstream failure.
 */
export async function geocode(query: string, options: GeocodeOptions = {}): Promise<GeocodedPlace[]> {
  const { now = Date.now(), timeoutMs = 3000, retries = 1, ...rest } = options;
  const key = query.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit && now - hit.at < GEOCODE_TTL_MS) return hit.places;

  const url = `${BASE}?${new URLSearchParams({ name: key, count: "10", language: "en", countryCode: "KE", format: "json" })}`;
  const body = await fetchJson(url, responseSchema, { timeoutMs, retries, ...rest });
  const places = (body.results ?? [])
    .filter((r) => (r.country_code ?? "KE") === "KE")
    .map((r) => ({ id: r.id, name: r.name, lat: r.latitude, lon: r.longitude, admin1: r.admin1 }));

  if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: now, places });
  return places;
}
