import "server-only";

import { Timestamp, type Firestore } from "firebase-admin/firestore";
import type { z } from "zod";
import { getDb } from "./admin";

/** Firestore collections used as caches (spec 2.7). */
export const CACHE_COLLECTIONS = [
  "weatherCells",
  "recentRain",
  "normals",
  "areaMaps",
  "markets",
  "aiAnswers",
  "aiFeedback",
  "rateLimits",
  "jobRuns",
] as const;
export type CacheCollection = (typeof CACHE_COLLECTIONS)[number];

export type CacheEntry<T> = {
  data: T;
  fetchedAt: Date;
  /** Age in milliseconds at the time of reading. */
  ageMs: number;
};

type StoredDoc = { data: unknown; fetchedAt: Timestamp };

/** Saves `data` under collection/id with the time it was fetched. */
export async function writeCache<T>(
  collection: CacheCollection,
  id: string,
  data: T,
  { fetchedAt = new Date(), db = getDb() }: { fetchedAt?: Date; db?: Firestore } = {},
): Promise<void> {
  await db
    .collection(collection)
    .doc(id)
    .set({ data, fetchedAt: Timestamp.fromDate(fetchedAt) } satisfies StoredDoc);
}

/**
 * Reads collection/id and validates the stored data with `schema`.
 * Returns null when the document is missing or no longer matches the schema (treat as a cache miss).
 */
export async function readCache<S extends z.ZodType>(
  collection: CacheCollection,
  id: string,
  schema: S,
  { now = new Date(), db = getDb() }: { now?: Date; db?: Firestore } = {},
): Promise<CacheEntry<z.infer<S>> | null> {
  const snap = await db.collection(collection).doc(id).get();
  if (!snap.exists) return null;

  const raw = snap.data() as Partial<StoredDoc> | undefined;
  if (!(raw?.fetchedAt instanceof Timestamp)) return null;

  const parsed = schema.safeParse(raw.data);
  if (!parsed.success) return null;

  const fetchedAt = raw.fetchedAt.toDate();
  return { data: parsed.data, fetchedAt, ageMs: now.getTime() - fetchedAt.getTime() };
}

/** True when an entry is younger than maxAgeMs. */
export function isFresh(entry: Pick<CacheEntry<unknown>, "ageMs">, maxAgeMs: number): boolean {
  return entry.ageMs >= 0 && entry.ageMs < maxAgeMs;
}
