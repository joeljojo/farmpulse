import { z } from "zod";

// Bundled boundary data in public/geo, built by scripts/geo/build-boundaries.mjs (FP-1.1).

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const lat = z.number().min(-5).max(5.5);
const lon = z.number().min(33.5).max(42.5);

export const countyPointSchema = z.object({
  pcode: z.string().regex(/^KEN\.\d{3}$/),
  name: z.string().min(1),
  slug,
  lat,
  lon,
});

export const subcountyPointSchema = z.object({
  pcode: z.string().regex(/^KEN\.\d{3}\.\d{3}$/),
  name: z.string().min(1),
  slug,
  countyPcode: z.string().regex(/^KEN\.\d{3}$/),
  county: z.string().min(1),
  countySlug: slug,
  lat,
  lon,
});

const position = z.tuple([z.number(), z.number()]);
const ring = z.array(position).min(4);
const polygonal = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1) }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(ring).min(1)).min(1) }),
]);

/** public/geo/ken-areas.json: names, URL slugs and a label point inside each area. */
export const areaIndexSchema = z.object({
  attribution: z.string().min(1),
  source: z.object({ dataset: z.string(), url: z.url(), provider: z.string(), licence: z.string() }),
  counties: z.array(countyPointSchema),
  subcounties: z.array(subcountyPointSchema),
  /** Land treated as Kenya by locate but not shown as an area (the Ilemi Triangle). */
  fallbackRegions: z.array(z.object({ name: z.string(), geometry: polygonal })),
});

const featureCollection = <P extends z.ZodType>(properties: P) =>
  z.object({
    type: z.literal("FeatureCollection"),
    attribution: z.string().min(1),
    features: z.array(z.object({ type: z.literal("Feature"), properties, geometry: polygonal })),
  });

/** public/geo/ken-counties.geojson */
export const countyBoundariesSchema = featureCollection(countyPointSchema.omit({ lat: true, lon: true }));
/** public/geo/ken-subcounties.geojson */
export const subcountyBoundariesSchema = featureCollection(subcountyPointSchema.omit({ lat: true, lon: true }));

/** A visitor's coordinates as they arrive at the server (already rounded in the browser, rounded again here). */
export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const coordinateParam = z
  .string()
  .trim()
  .regex(/^-?\d{1,3}(\.\d{1,6})?$/)
  .transform(Number);

/** GET /api/locate?lat=&lon= query (spec 2.8). Strings, as they come from the URL. */
export const locateQuerySchema = z.object({
  lat: coordinateParam.pipe(z.number().min(-90).max(90)),
  lon: coordinateParam.pipe(z.number().min(-180).max(180)),
});

const areaRefSchema = z.object({ pcode: z.string(), name: z.string(), slug: z.string() });

export const locationSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  cellId: z.string(),
  county: areaRefSchema,
  subcounty: areaRefSchema,
  match: z.enum(["inside", "nearest"]),
});

/** GET /api/locate answer: null when the point is not in Kenya (ADR 0004). */
export const locateResponseSchema = z.object({ location: locationSchema.nullable() });
export type LocatedArea = z.infer<typeof locationSchema>;
export type LocateResponse = z.infer<typeof locateResponseSchema>;

export type Polygonal = z.infer<typeof polygonal>;
export type CountyBoundaries = z.infer<typeof countyBoundariesSchema>;
export type SubcountyBoundaries = z.infer<typeof subcountyBoundariesSchema>;
export type CountyPoint = z.infer<typeof countyPointSchema>;
export type SubcountyPoint = z.infer<typeof subcountyPointSchema>;
export type AreaIndex = z.infer<typeof areaIndexSchema>;
