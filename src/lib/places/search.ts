// FP-1.3 search: bundled sub-county names (instant, offline) first, then towns from Open-Meteo geocoding.
import "server-only";

import Fuse from "fuse.js";
import { roundToGrid } from "@/lib/advice/grid";
import { loadBoundaries } from "@/lib/advice/boundaries";
import { locate, subcountyCell } from "@/lib/advice/locate";
import { geocode, type GeocodedPlace } from "@/lib/integrations/open-meteo-geocoding";
import type { SubcountyPoint } from "@/lib/schemas/geo";
import type { Place } from "@/lib/schemas/places";

export const MAX_SUBCOUNTIES = 5;
export const MAX_RESULTS = 8;
/** Geocoding is only worth a call once the query is specific enough. */
export const MIN_GEOCODE_LENGTH = 3;

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .trim();

/**
 * Rank sub-counties for a query. Tiers: name starts with the query, then a word in the name does, then the
 * county name does. Only when none of those match, Fuse.js fuzzy matches (typos). Ties sort by name, so
 * "Gatu" gives Gatundu North before Gatundu South.
 */
export function createSubcountySearch(subcounties: SubcountyPoint[]) {
  const items = subcounties.map((s) => ({ s, name: norm(s.name), county: norm(s.county) }));
  const fuse = new Fuse(items, {
    keys: [
      { name: "name", weight: 3 },
      { name: "county", weight: 1 },
    ],
    includeScore: true,
    threshold: 0.35,
    ignoreLocation: true,
  });

  return function search(query: string, limit = MAX_SUBCOUNTIES): SubcountyPoint[] {
    const q = norm(query);
    if (q.length < 2) return [];
    const tierOf = (it: (typeof items)[number]) =>
      it.name.startsWith(q) ? 0 : it.name.split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : it.county.startsWith(q) ? 2 : -1;

    const ranked = new Map<string, { s: SubcountyPoint; tier: number; score: number }>();
    for (const it of items) {
      const tier = tierOf(it);
      if (tier >= 0) ranked.set(it.s.pcode, { s: it.s, tier, score: 0 });
    }
    if (ranked.size === 0)
      for (const r of fuse.search(q)) ranked.set(r.item.s.pcode, { s: r.item.s, tier: 3, score: r.score ?? 1 });
    return [...ranked.values()]
      .sort((a, b) => a.tier - b.tier || a.score - b.score || a.s.name.localeCompare(b.s.name))
      .slice(0, limit)
      .map((r) => r.s);
  };
}

let subcountySearch: ReturnType<typeof createSubcountySearch> | undefined;

async function subcountyPlace(s: SubcountyPoint): Promise<Place> {
  const cell = (await subcountyCell(s.pcode)) ?? { lat: roundToGrid(s.lat), lon: roundToGrid(s.lon) };
  return {
    id: `sc:${s.pcode}`,
    kind: "subcounty",
    name: s.name,
    subcounty: s.name,
    subcountySlug: s.slug,
    county: s.county,
    countySlug: s.countySlug,
    ...cell,
  };
}

async function geocodedPlace(g: GeocodedPlace): Promise<Place | null> {
  const loc = await locate(g.lat, g.lon);
  if (!loc) return null;
  return {
    id: `gn:${g.id}`,
    kind: "place",
    name: g.name,
    subcounty: loc.subcounty.name,
    subcountySlug: loc.subcounty.slug,
    county: loc.county.name,
    countySlug: loc.county.slug,
    lat: loc.lat,
    lon: loc.lon,
  };
}

/** Sub-county matches first, then geocoded towns that add something (a new name or a new cell). */
export function mergePlaces(subcounties: Place[], towns: Place[], max = MAX_RESULTS): Place[] {
  const names = new Set(subcounties.map((p) => norm(p.name)));
  const seen = new Set<string>();
  const extra: Place[] = [];
  for (const t of towns) {
    const key = `${norm(t.name)}|${t.lat}|${t.lon}`;
    if (names.has(norm(t.name)) || seen.has(key)) continue;
    seen.add(key);
    extra.push(t);
  }
  return [...subcounties, ...extra].slice(0, max);
}

export type SearchResult = {
  results: Place[];
  /** False when geocoding failed: the answer has only sub-counties and should not be cached for long. */
  complete: boolean;
};

export async function searchPlaces(query: string): Promise<SearchResult> {
  if (!subcountySearch) subcountySearch = createSubcountySearch((await loadBoundaries()).index.subcounties);
  const local = await Promise.all(subcountySearch(query).map(subcountyPlace));
  if (norm(query).length < MIN_GEOCODE_LENGTH) return { results: local, complete: true };

  try {
    const towns = (await Promise.all((await geocode(query)).map(geocodedPlace))).filter((p): p is Place => p !== null);
    return { results: mergePlaces(local, towns), complete: true };
  } catch (error) {
    console.warn("places: geocoding unavailable, returning sub-counties only:", (error as Error).message);
    return { results: local, complete: false };
  }
}
