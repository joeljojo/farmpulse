// FP-2.4 on the Firestore emulator: the transaction counts concurrent requests exactly, and stores no IP.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/lib/firebase/admin";
import { checkRateLimit, firestoreRateStore } from "@/lib/firebase/rate-limit";
import { clearEmulator } from "./emulator";

beforeEach(clearEmulator);
afterAll(clearEmulator);

describe("rate limits on the emulator", () => {
  it("counts a burst of parallel requests exactly: 55 in a row, then 10 at once, lets 5 through", async () => {
    const store = firestoreRateStore();
    const now = new Date("2026-12-16T09:00:00Z");
    const one = () => checkRateLimit("weather", "203.0.113.7", { store, secret: "s", now });
    for (let i = 0; i < 55; i++) expect((await one()).ok).toBe(true);
    const burst = await Promise.all(Array.from({ length: 10 }, one));
    expect(burst.filter((r) => r.ok)).toHaveLength(5);
    expect(burst.filter((r) => !r.ok)).toHaveLength(5);

    const docs = await getDb().collection("rateLimits").get();
    expect(docs.size).toBe(1);
    const doc = docs.docs[0];
    expect(doc.id).toMatch(/^2026-12-16_[0-9a-f]{64}$/);
    expect(JSON.stringify(doc.data())).not.toContain("203.0.113");
    expect(doc.data().expireAt.toDate().toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });

  it("allows 5 AI questions a day", async () => {
    const store = firestoreRateStore();
    const ask = () => checkRateLimit("ask", "198.51.100.4", { store, secret: "s", now: new Date("2026-12-16T09:00:00Z") });
    for (let i = 0; i < 5; i++) expect((await ask()).ok).toBe(true);
    expect(await ask()).toEqual({ ok: false, retryAfterS: 12 * 3600 });
  });
});
