// FP-1.5: the advice URL /advice/{county}/{sub-county}?lat=&lon= → the area to show.
// The path names the area; lat/lon pick the weather cell. Both survive reloads and sharing.
import "server-only";

import { roundToGrid } from "@/lib/advice/grid";
import { loadBoundaries } from "@/lib/advice/boundaries";
import { locate, subcountyCell } from "@/lib/advice/locate";
import { adviceHref, cropChoice } from "@/lib/places/href";
import { locateQuerySchema, type SubcountyPoint } from "@/lib/schemas/geo";

export type AreaView = {
  county: { name: string; slug: string };
  subcounty: { name: string; slug: string };
  lat: number;
  lon: number;
};

export type Resolution = { kind: "ok"; area: AreaView } | { kind: "redirect"; href: string } | { kind: "notFound" };

export async function findSubcounty(countySlug: string, subcountySlug: string): Promise<SubcountyPoint | undefined> {
  const { index } = await loadBoundaries();
  return index.subcounties.find((s) => s.countySlug === countySlug && s.slug === subcountySlug);
}

/** Every sub-county path, for generateStaticParams. */
export async function allAreaParams(): Promise<{ county: string; subcounty: string }[]> {
  const { index } = await loadBoundaries();
  return index.subcounties.map((s) => ({ county: s.countySlug, subcounty: s.slug }));
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Decide what an advice URL shows.
 * - Unknown county/sub-county: not found.
 * - Missing, invalid or out-of-county coordinates: redirect to the sub-county's own grid cell.
 * - Coordinates finer than 0.1°: redirect to the rounded URL (one canonical URL per area and cell).
 */
export async function resolveArea(
  countySlug: string,
  subcountySlug: string,
  search: { lat?: string | string[]; lon?: string | string[]; crop?: string | string[]; stage?: string | string[] },
): Promise<Resolution> {
  const s = await findSubcounty(countySlug, subcountySlug);
  if (!s) return { kind: "notFound" };

  const toOwnCell = async (): Promise<Resolution> => {
    const cell = (await subcountyCell(s.pcode)) ?? { lat: roundToGrid(s.lat), lon: roundToGrid(s.lon) };
    return { kind: "redirect", href: adviceHref({ countySlug, subcountySlug, ...cell }, cropChoice(search)) };
  };

  const rawLat = first(search.lat);
  const rawLon = first(search.lon);
  const parsed = locateQuerySchema.safeParse({ lat: rawLat ?? "", lon: rawLon ?? "" });
  if (!parsed.success) return toOwnCell();

  const lat = roundToGrid(parsed.data.lat);
  const lon = roundToGrid(parsed.data.lon);
  // A cell in another county (a mistyped or edited link) would give advice for the wrong place.
  const loc = await locate(lat, lon);
  if (!loc || loc.county.slug !== countySlug) return toOwnCell();

  if (rawLat !== lat.toFixed(1) || rawLon !== lon.toFixed(1)) {
    return { kind: "redirect", href: adviceHref({ countySlug, subcountySlug, lat, lon }, cropChoice(search)) };
  }
  return {
    kind: "ok",
    area: { county: { name: s.county, slug: s.countySlug }, subcounty: { name: s.name, slug: s.slug }, lat, lon },
  };
}
