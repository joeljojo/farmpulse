// The last area a visitor opened, kept in localStorage for the next visit (spec 2.3 step 4). Browser-only.
// Holds only what the URL already shows: names, slugs and the 0.1° cell. Never exact coordinates.
import * as z from "zod/mini"; // zod/mini: read in the browser (FP-6.3)

export const LAST_AREA_KEY = "fp-last-area";

export const lastAreaSchema = z.object({
  county: z.string().check(z.minLength(1), z.maxLength(60)),
  countySlug: z.string().check(z.regex(/^[a-z0-9-]+$/)),
  subcounty: z.string().check(z.minLength(1), z.maxLength(60)),
  subcountySlug: z.string().check(z.regex(/^[a-z0-9-]+$/)),
  lat: z.number().check(z.gte(-5), z.lte(6)),
  lon: z.number().check(z.gte(33), z.lte(43)),
});
export type LastArea = z.infer<typeof lastAreaSchema>;

export function saveLastArea(area: LastArea): void {
  try {
    localStorage.setItem(LAST_AREA_KEY, JSON.stringify(lastAreaSchema.parse(area)));
  } catch {
    // Storage blocked or full: the URL still works, the area just isn't remembered.
  }
}

export function parseLastArea(raw: string | null): LastArea | null {
  if (!raw) return null;
  try {
    const parsed = lastAreaSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearLastArea(): void {
  try {
    localStorage.removeItem(LAST_AREA_KEY);
  } catch {
    // ignore
  }
}
