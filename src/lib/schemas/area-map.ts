// areaMaps/latest (spec 2.7, FP-4.3): forecast rain for the next 7 and 16 days at each county's label point, with
// ranks (1 = wettest). Rebuilt once a day by the cron job, or on demand when missing or too old.
import { z } from "zod";

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const mm = z.number().nonnegative().nullable();
const rank = z.number().int().positive().nullable();

export const countyRainSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  /** The grid cell asked about: the county's label point, rounded to 0.1°. */
  lat: z.number(),
  lon: z.number(),
  rain7Mm: mm,
  rain16Mm: mm,
  rank7: rank,
  rank16: rank,
});

export const areaMapSchema = z.object({
  /** First forecast day (today in Nairobi when it was built) and the last. */
  from: localDate,
  to: localDate,
  model: z.string(),
  counties: z.array(countyRainSchema).length(47),
});

export type CountyRain = z.infer<typeof countyRainSchema>;
export type AreaMap = z.infer<typeof areaMapSchema>;

/** jobRuns/{id} (spec 2.7): how a cron run went. Kept 30 days. */
export const jobRunSchema = z.object({
  job: z.string(),
  ok: z.boolean(),
  startedAt: z.iso.datetime(),
  durationMs: z.number().int().nonnegative(),
  detail: z.string(),
});
export type JobRun = z.infer<typeof jobRunSchema>;
