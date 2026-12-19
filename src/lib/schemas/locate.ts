// GET /api/locate answer (FP-1.4), parsed in the browser. zod/mini keeps the client bundle small (FP-6.3, ADR 0012).
import * as z from "zod/mini";

const areaRefSchema = z.object({ pcode: z.string(), name: z.string(), slug: z.string() });

export const locationSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  cellId: z.string(),
  county: areaRefSchema,
  subcounty: areaRefSchema,
  match: z.enum(["inside", "nearest"]),
});

/** null when the point is not in Kenya (ADR 0004). */
export const locateResponseSchema = z.object({ location: z.nullable(locationSchema) });
export type LocatedArea = z.infer<typeof locationSchema>;
export type LocateResponse = z.infer<typeof locateResponseSchema>;
