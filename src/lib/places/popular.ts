// "Popular areas" on the home page (mockup): main farming towns, linked to the sub-county they lie in.
import "server-only";

import { locate } from "@/lib/advice/locate";
import { adviceHref } from "@/lib/places/href";

/** Town centres (GeoNames). Rounded to the 0.1° grid before use, like any other point. */
export const POPULAR_TOWNS = [
  { name: "Kitale", lat: 1.0157, lon: 35.0062 },
  { name: "Eldoret", lat: 0.5143, lon: 35.2698 },
  { name: "Nakuru", lat: -0.3031, lon: 36.08 },
  { name: "Meru", lat: 0.0463, lon: 37.6559 },
  { name: "Embu", lat: -0.5389, lon: 37.4596 },
  { name: "Machakos", lat: -1.5177, lon: 37.2634 },
  { name: "Kisii", lat: -0.6817, lon: 34.7667 },
  { name: "Bungoma", lat: 0.5635, lon: 34.5606 },
] as const;

export type PopularArea = { name: string; href: string; area: string };

export async function popularAreas(): Promise<PopularArea[]> {
  const out: PopularArea[] = [];
  for (const town of POPULAR_TOWNS) {
    const loc = await locate(town.lat, town.lon);
    if (!loc) continue;
    out.push({
      name: town.name,
      area: `${loc.subcounty.name}, ${loc.county.name}`,
      href: adviceHref({ countySlug: loc.county.slug, subcountySlug: loc.subcounty.slug, lat: loc.lat, lon: loc.lon }),
    });
  }
  return out;
}

/**
 * The popular areas' paths, for the other area tabs' generateStaticParams (ADR 0010 §4): their shells are prerendered
 * and every other area renders on its first visit.
 */
export async function popularAreaParams(): Promise<{ county: string; subcounty: string }[]> {
  const seen = new Map<string, { county: string; subcounty: string }>();
  for (const town of POPULAR_TOWNS) {
    const loc = await locate(town.lat, town.lon);
    if (loc) seen.set(`${loc.county.slug}/${loc.subcounty.slug}`, { county: loc.county.slug, subcounty: loc.subcounty.slug });
  }
  return [...seen.values()];
}
