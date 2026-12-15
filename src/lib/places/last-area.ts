// The last area a visitor opened, kept in localStorage for the next visit (spec 2.3 step 4). Browser-only.
// Holds only what the URL already shows: names, slugs and the 0.1° cell. Never exact coordinates.
import { z } from "zod";

export const LAST_AREA_KEY = "fp-last-area";

export const lastAreaSchema = z.object({
  county: z.string().min(1).max(60),
  countySlug: z.string().regex(/^[a-z0-9-]+$/),
  subcounty: z.string().min(1).max(60),
  subcountySlug: z.string().regex(/^[a-z0-9-]+$/),
  lat: z.number().min(-5).max(6),
  lon: z.number().min(33).max(43),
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
