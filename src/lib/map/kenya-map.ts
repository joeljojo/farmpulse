// The projected county and sub-county outlines (scripts/geo/build-map-paths.mjs) and the same projection for points,
// so the visitor's pin lands where the outlines are. Server-only: the page sends only the paths it draws.
import "server-only";

import data from "@/lib/map/kenya-map.json";

export type CountyShape = { slug: string; name: string; short: string; d: string; label: [number, number] | null };

export const KENYA_MAP = {
  width: data.width,
  height: data.height,
  attribution: data.attribution,
  counties: data.counties as CountyShape[],
};

/** SVG coordinates of a point, in the map's units. */
export function project(lat: number, lon: number): [number, number] {
  const { lonMin, latMax, k, cosLat, pad } = data.projection;
  return [pad + (lon - lonMin) * cosLat * k, pad + (latMax - lat) * k];
}

/** The outline of one sub-county, or null for an unknown one. */
export function subcountyPath(countySlug: string, subcountySlug: string): string | null {
  return (data.subcounties as Record<string, string>)[`${countySlug}/${subcountySlug}`] ?? null;
}
