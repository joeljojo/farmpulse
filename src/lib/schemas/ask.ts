// POST /api/ask and /api/ask/feedback bodies (spec 2.8, FP-5.4), and the events streamed back. The browser sends the
// grid-rounded cell only (CLAUDE.md rule 3) and a random device ID for the daily limit. zod/mini: the Ask page parses
// the stream events in the browser (FP-6.3, ADR 0012).
import * as z from "zod/mini";
import { CROP_KEYS, STAGE_KEYS } from "@/lib/advice/crops";

const slug = z.string().check(z.minLength(1), z.maxLength(80), z.regex(/^[a-z0-9-]+$/));
/** On the 0.1° grid: at most one decimal. */
const gridCoord = (min: number, max: number) =>
  z
    .number()
    .check(
      z.gte(min),
      z.lte(max),
      z.refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, "must be on the 0.1° grid"),
    );

export const askRequestSchema = z.object({
  county: slug,
  subcounty: slug,
  lat: gridCoord(-5, 6),
  lon: gridCoord(33, 43),
  crop: z.enum(CROP_KEYS),
  stage: z.enum(STAGE_KEYS),
  /** The guard limits it to 400 characters; anything longer than this is not a question. */
  question: z.string().check(z.maxLength(2000)),
  deviceId: z.uuid(),
});
export type AskRequest = z.infer<typeof askRequestSchema>;

export const feedbackRequestSchema = z.object({ id: z.uuid(), thumbs: z.enum(["up", "down"]) });

/** Server-sent events of the answer stream. */
export const askStreamEventSchema = z.discriminatedUnion("type", [
  /** First: the id for thumbs feedback (none for fixed answers) and the questions left today (none when not counted). */
  z.object({ type: z.literal("meta"), remaining: z.nullable(z.int().check(z.nonnegative())) }),
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("replace"), text: z.string() }),
  z.object({
    type: z.literal("done"),
    id: z.nullable(z.string()),
    source: z.enum(["ai", "cache", "guard"]),
    reason: z.optional(z.string()),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type AskStreamEvent = z.infer<typeof askStreamEventSchema>;
