// The advice URL for an area (spec 2.3 step 4): /advice/{county}/{sub-county}?lat=&lon= with grid coordinates.
// Browser-safe.
import { roundToGrid } from "@/lib/advice/grid";

export type AreaLink = { countySlug: string; subcountySlug: string; lat: number; lon: number };

export function adviceHref({ countySlug, subcountySlug, lat, lon }: AreaLink): string {
  const q = new URLSearchParams({ lat: roundToGrid(lat).toFixed(1), lon: roundToGrid(lon).toFixed(1) });
  return `/advice/${encodeURIComponent(countySlug)}/${encodeURIComponent(subcountySlug)}?${q}`;
}
