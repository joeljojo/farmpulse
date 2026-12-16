// 1991–2020 normals for one grid cell (spec 2.7 normals/{lat_lon}, FP-2.3). Computed once per cell, kept forever.
import { z } from "zod";

/** Bump when the computation changes: stored normals with another version are recomputed. */
export const NORMALS_VERSION = 1;

const mm = z.number().nonnegative();
const quartiles = z.object({ p25: z.number(), p50: z.number(), p75: z.number() });

export const seasonNormalsSchema = z.object({
  /** First day, "MM-DD", and length of the season in days. */
  start: z.string().regex(/^\d{2}-\d{2}$/),
  lengthDays: z.number().int().positive(),
  /** Rain added up from the season start to the end of day i (index 0 = first day), 25th/50th/75th percentile. */
  cumulativeRainMm: z.object({ p25: z.array(mm), p50: z.array(mm), p75: z.array(mm) }),
  onset: z.object({
    /** Onset date per year, or null when the rains did not start within the season. */
    byYear: z.array(z.object({ year: z.number().int(), date: z.string().nullable() })),
    /** Quartiles of the onset day (0 = season start) over the years with an onset; null if fewer than 3. */
    day: quartiles.nullable(),
  }),
  /** Longest run of dry days within the season, quartiles over the years. */
  longestDrySpellDays: quartiles,
});

export const normalsSchema = z.object({
  version: z.literal(NORMALS_VERSION),
  cellId: z.string(),
  gridPoint: z.object({ lat: z.number(), lon: z.number(), elevationM: z.number().nullable() }),
  period: z.object({ start: z.string(), end: z.string(), years: z.number().int() }),
  model: z.string(),
  computedAt: z.iso.datetime(),
  seasons: z.object({ long: seasonNormalsSchema, short: seasonNormalsSchema }),
  /** Rainy days (≥ 1 mm) in each calendar month, January first: mean and quartiles over the years. */
  rainyDaysPerMonth: z.array(quartiles.extend({ mean: z.number() })).length(12),
  /** Daily 0–28 cm soil moisture (m³/m³): the tercile limits for Dry / Moist / Wet, and the observed range. */
  soilMoisture0to28: z.object({ min: z.number(), p33: z.number(), p67: z.number(), max: z.number() }),
});

export type SeasonNormals = z.infer<typeof seasonNormalsSchema>;
export type Normals = z.infer<typeof normalsSchema>;
