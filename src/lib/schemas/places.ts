import { z } from "zod";

// GET /api/places?q= (FP-1.3). Shared by the route handler and the search box.

export const placesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .regex(/^[\p{L}\p{N} '’.,-]+$/u),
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
