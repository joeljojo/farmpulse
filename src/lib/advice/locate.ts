// FP-1.2 locate: rounded coordinates → grid cell, county and sub-county (spec 2.3 step 3).
import "server-only";

import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import distance from "@turf/distance";
import pointToPolygonDistance from "@turf/point-to-polygon-distance";
import { cellId, roundToGrid } from "@/lib/advice/grid";
import { loadBoundaries, type Boundaries } from "@/lib/advice/boundaries";
import { coordinatesSchema, type Polygonal } from "@/lib/schemas/geo";

/**
 * How far outside every county a point may be and still count as Kenya. Rounding to 0.1° moves a point by at
 * most half a cell each way, about 7.9 km on the diagonal, so a farm on the coast, a lake shore or the border
 * can round to a cell centre just outside the polygons. Anything further away is not in Kenya.
 */
export const MAX_OUTSIDE_KM = 10;

export type AreaRef = { pcode: string; name: string; slug: string };

export type Location = {
  /** Rounded to 0.1°. */
  lat: number;
  lon: number;
  cellId: string;
  county: AreaRef;
  subcounty: AreaRef;
  /** "inside": the point is in the sub-county. "nearest": it is outside every polygon; nearest label point used. */
  match: "inside" | "nearest";
};

type BBox = [west: number, south: number, east: number, north: number];

function bboxOf(geometry: Polygonal): BBox {
  const rings = geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0]);
  const box: BBox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings)
    for (const [x, y] of ring) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  return box;
}

const inBox = ([x, y]: [number, number], [w, s, e, n]: BBox) => x >= w && x <= e && y >= s && y <= n;

/** Build a locate function over the given boundary data. Pure; `locate` below uses the bundled files. */
export function createLocator({ counties, subcounties, index }: Boundaries) {
  const shapes = subcounties.features.map((f) => ({ props: f.properties, geometry: f.geometry, box: bboxOf(f.geometry) }));
  const countyShapes = counties.features.map((f) => ({ geometry: f.geometry, box: bboxOf(f.geometry) }));
  const fallbackRegions = index.fallbackRegions.map((r) => r.geometry);

  const toLocation = (
    lat: number,
    lon: number,
    s: { pcode: string; name: string; slug: string; countyPcode: string; county: string; countySlug: string },
    match: Location["match"],
  ): Location => ({
    lat,
    lon,
    cellId: cellId(lat, lon),
    county: { pcode: s.countyPcode, name: s.county, slug: s.countySlug },
    subcounty: { pcode: s.pcode, name: s.name, slug: s.slug },
    match,
  });

  const isNearKenya = (pt: [number, number]) =>
    fallbackRegions.some((g) => booleanPointInPolygon(pt, g)) ||
    countyShapes.some((c) => pointToPolygonDistance(pt, c.geometry, { units: "kilometers" }) <= MAX_OUTSIDE_KM);

  /**
   * Find the area for a point. The point is rounded to 0.1° first. Returns null when it is not in Kenya
   * (more than MAX_OUTSIDE_KM from every county and not in a fallback region).
   */
  return function locateIn(rawLat: number, rawLon: number): Location | null {
    const { lat: inLat, lon: inLon } = coordinatesSchema.parse({ lat: rawLat, lon: rawLon });
    const lat = roundToGrid(inLat);
    const lon = roundToGrid(inLon);
    const pt: [number, number] = [lon, lat];

    for (const shape of shapes)
      if (inBox(pt, shape.box) && booleanPointInPolygon(pt, shape.geometry))
        return toLocation(lat, lon, shape.props, "inside");

    if (!isNearKenya(pt)) return null;

    let best = index.subcounties[0];
    let bestKm = Infinity;
    for (const s of index.subcounties) {
      const km = distance(pt, [s.lon, s.lat], { units: "kilometers" });
      if (km < bestKm) [best, bestKm] = [s, km];
    }
    return toLocation(lat, lon, best, "nearest");
  };
}

let locator: ReturnType<typeof createLocator> | undefined;

/** Locate a point using the bundled boundaries in public/geo (loaded once per server instance). */
export async function locate(lat: number, lon: number): Promise<Location | null> {
  locator ??= createLocator(await loadBoundaries());
  return locator(lat, lon);
}
