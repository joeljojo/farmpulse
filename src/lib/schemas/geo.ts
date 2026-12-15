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

/** public/geo/ken-areas.json: names, URL slugs and a label point inside each area. */
export const areaIndexSchema = z.object({
  attribution: z.string().min(1),
  source: z.object({ dataset: z.string(), url: z.url(), provider: z.string(), licence: z.string() }),
  counties: z.array(countyPointSchema),
  subcounties: z.array(subcountyPointSchema),
});

const polygonal = z.object({
  type: z.enum(["Polygon", "MultiPolygon"]),
  coordinates: z.array(z.unknown()).min(1),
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

export type CountyPoint = z.infer<typeof countyPointSchema>;
export type SubcountyPoint = z.infer<typeof subcountyPointSchema>;
export type AreaIndex = z.infer<typeof areaIndexSchema>;
