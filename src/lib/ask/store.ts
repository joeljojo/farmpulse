// Ask FarmPulse storage (spec 2.7, FP-5.4). aiAnswers/{key}: the answer to an identical question for the same cell,
// day, crop and stage, kept a day, so a repeated question costs no Gemini call. aiFeedback/{id}: the question, the
// answer and the visitor's thumbs, with no location, no IP and no device, kept 90 days to improve the prompt.
// Both carry expireAt for a Firestore TTL policy.
import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import { getDb } from "@/lib/firebase/admin";
import { nairobiDate } from "@/lib/firebase/rate-limit";

const DAY_MS = 24 * 60 * 60 * 1000;
export const FEEDBACK_DAYS = 90;

export type AnswerKey = { promptVersion: string; cellId: string; crop: string; stage: string; question: string; now: Date };

/** The same question in other words of case, spacing or punctuation is the same question. */
export const normalizeQuestion = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** aiAnswers document id: a hash, so the question text is not readable from the id. */
export function answerKey({ promptVersion, cellId, crop, stage, question, now }: AnswerKey): string {
  return createHash("sha256")
    .update([promptVersion, cellId, nairobiDate(now), crop, stage, normalizeQuestion(question)].join("|"))
    .digest("hex");
}

const cachedAnswerSchema = z.object({ answer: z.string().min(1), expireAt: z.instanceof(Timestamp) });

export async function readCachedAnswer(key: string, now = new Date(), db: Firestore = getDb()): Promise<string | null> {
  const snap = await db.collection("aiAnswers").doc(key).get();
  const parsed = cachedAnswerSchema.safeParse(snap.data());
  if (!parsed.success || parsed.data.expireAt.toMillis() <= now.getTime()) return null;
  return parsed.data.answer;
}

export async function writeCachedAnswer(key: string, answer: string, now = new Date(), db: Firestore = getDb()): Promise<void> {
  await db
    .collection("aiAnswers")
    .doc(key)
    .set({ answer, createdAt: Timestamp.fromDate(now), expireAt: Timestamp.fromMillis(now.getTime() + DAY_MS) });
}

export type FeedbackRecord = {
  question: string;
  answer: string;
  source: "ai" | "cache";
  /** Why the answer was replaced or flagged, if it was. */
  flag: string | null;
  promptVersion: string;
};

/** Saves an answered question without location, IP or device. Returns the id the thumbs buttons send back. */
export async function saveFeedbackRecord(record: FeedbackRecord, now = new Date(), db: Firestore = getDb()): Promise<string> {
  const id = randomUUID();
  await db
    .collection("aiFeedback")
    .doc(id)
    .set({
      ...record,
      language: "en",
      thumbs: null,
      createdAt: Timestamp.fromDate(now),
      expireAt: Timestamp.fromMillis(now.getTime() + FEEDBACK_DAYS * DAY_MS),
    });
  return id;
}

/** Records thumbs up or down on an answer. False when there is no such answer. */
export async function setThumbs(id: string, thumbs: "up" | "down", db: Firestore = getDb()): Promise<boolean> {
  const ref = db.collection("aiFeedback").doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    tx.update(ref, { thumbs });
    return true;
  });
}
