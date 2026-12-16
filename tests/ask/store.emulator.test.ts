// FP-5.4 on the Firestore emulator: the day's answer cache, and feedback stored without location, IP or device.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { answerKey, normalizeQuestion, readCachedAnswer, saveFeedbackRecord, setThumbs, writeCachedAnswer } from "@/lib/ask/store";
import { getDb } from "@/lib/firebase/admin";
import { clearEmulator } from "../firebase/emulator";

beforeEach(clearEmulator);
afterAll(clearEmulator);

const NOW = new Date("2026-12-16T09:00:00Z");
const key = (question: string, now = NOW) =>
  answerKey({ promptVersion: "v1", cellId: "-0.9_36.8", crop: "maize", stage: "growing", question, now });

describe("aiAnswers", () => {
  it("returns the answer to the same question, cell and day, whatever the case and punctuation", async () => {
    expect(normalizeQuestion("  Is it SAFE to spray, today?? ")).toBe("is it safe to spray today");
    expect(key("Is it safe to spray today?")).toBe(key("is it safe to spray today"));
    expect(key("Is it safe to spray today?")).not.toBe(key("Is it safe to spray today?", new Date("2026-12-17T09:00:00Z")));
    await writeCachedAnswer(key("Is it safe to spray today?"), "**Yes.**", NOW);
    expect(await readCachedAnswer(key("is it safe to spray today"), NOW)).toBe("**Yes.**");
    // Kept a day.
    expect(await readCachedAnswer(key("Is it safe to spray today?"), new Date(NOW.getTime() + 25 * 3600_000))).toBeNull();
    expect(await readCachedAnswer(key("Something else?"), NOW)).toBeNull();
  });
});

describe("aiFeedback", () => {
  it("keeps the question, answer and thumbs for 90 days, and nothing about the visitor", async () => {
    const id = await saveFeedbackRecord({ question: "Q?", answer: "A.", source: "ai", flag: null, promptVersion: "v1" }, NOW);
    expect(await setThumbs(id, "down")).toBe(true);
    const doc = (await getDb().collection("aiFeedback").doc(id).get()).data()!;
    expect(Object.keys(doc).sort()).toEqual(["answer", "createdAt", "expireAt", "flag", "language", "promptVersion", "question", "source", "thumbs"]);
    expect(doc).toMatchObject({ question: "Q?", answer: "A.", thumbs: "down", language: "en" });
    expect(doc.expireAt.toDate().toISOString()).toBe("2027-03-16T09:00:00.000Z");
  });

  it("does not create a record from feedback alone", async () => {
    expect(await setThumbs("00000000-0000-4000-8000-000000000000", "up")).toBe(false);
    expect((await getDb().collection("aiFeedback").get()).size).toBe(0);
  });
});
