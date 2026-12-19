// GET /api/places?q= (FP-1.3). Shared by the route handler and the search box, so it uses zod/mini: the browser only
// bundles the checks it needs (FP-6.3, ADR 0012).
import * as z from "zod/mini";

export const placesQuerySchema = z.object({
  q: z
    .string()
    .check(z.trim(), z.toLowerCase(), z.minLength(2), z.maxLength(60), z.regex(/^[\p{L}\p{N} '’.,-]+$/u)),
});

export const placeSchema = z.object({
  /** "sc:<pcode>" for a sub-county, "gn:<geonames id>" for a town or village from geocoding. */
  id: z.string(),
  kind: z.enum(["subcounty", "place"]),
  /** What the visitor typed for: the sub-county or the town name. */
  name: z.string(),
  subcounty: z.string(),
  subcountySlug: z.string(),
  county: z.string(),
  countySlug: z.string(),
  /** Grid cell (0.1°) inside the sub-county. */
  lat: z.number(),
  lon: z.number(),
});

export const placesResponseSchema = z.object({ results: z.array(placeSchema) });

export type Place = z.infer<typeof placeSchema>;
export type PlacesResponse = z.infer<typeof placesResponseSchema>;
