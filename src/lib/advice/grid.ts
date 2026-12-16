// The 0.1° grid (about 11 km) every location is snapped to (spec 2.3). Safe to import in the browser:
// the browser rounds before sending, so exact coordinates never leave the device (CLAUDE.md rule 3).

/** Grid step in degrees. */
export const GRID_STEP = 0.1;

/** Snap a latitude or longitude to the 0.1° grid. Never returns -0. */
export function roundToGrid(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError(`Not a coordinate: ${value}`);
  // toFixed avoids binary noise such as 36.900000000000006; adding 0 turns -0 into 0.
  return Number((Math.round(value * 10) / 10).toFixed(1)) + 0;
}

/** Firestore id of a grid cell, "lat_lon" with one decimal each, e.g. "-1.0_36.9" (spec 2.7). */
export function cellId(lat: number, lon: number): string {
  return `${roundToGrid(lat).toFixed(1)}_${roundToGrid(lon).toFixed(1)}`;
}

/** The cell's centre from its id, or null if the id is not a canonical cell id ("-1.0_36.9", not "-1_36.90"). */
export function parseCellId(id: string): { lat: number; lon: number } | null {
  const m = /^(-?\d{1,2}\.\d)_(-?\d{1,3}\.\d)$/.exec(id);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || cellId(lat, lon) !== id) return null;
  return { lat, lon };
}
