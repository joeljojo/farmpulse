import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { getDb } from "@/lib/firebase/admin";
import { isFresh, readCache, writeCache } from "@/lib/firebase/cache";
import { clearEmulator } from "./emulator";

const bundleSchema = z.object({
  cellId: z.string(),
  daily: z.array(z.object({ date: z.string(), rainMm: z.number() })),
});

beforeEach(clearEmulator);
afterAll(clearEmulator);

describe("Firestore cache on the emulator", () => {
  it("writes a cache doc and reads the same data back", async () => {
    const fetchedAt = new Date("2026-12-14T06:00:00Z");
    const bundle = { cellId: "-1.0_36.9", daily: [{ date: "2026-12-14", rainMm: 12.5 }] };

    await writeCache("weatherCells", bundle.cellId, bundle, { fetchedAt });
    const entry = await readCache("weatherCells", bundle.cellId, bundleSchema, {
      now: new Date("2026-12-14T07:00:00Z"),
    });

    expect(entry).not.toBeNull();
    expect(entry!.data).toEqual(bundle);
    expect(entry!.fetchedAt.toISOString()).toBe(fetchedAt.toISOString());
    expect(entry!.ageMs).toBe(60 * 60 * 1000);
    expect(isFresh(entry!, 3 * 60 * 60 * 1000)).toBe(true);
  });

  it("really stored the doc in Firestore", async () => {
    await writeCache("weatherCells", "0.0_37.0", { cellId: "0.0_37.0", daily: [] });
    const snap = await getDb().collection("weatherCells").doc("0.0_37.0").get();
    expect(snap.exists).toBe(true);
  });

  it("treats a missing doc as a cache miss", async () => {
    expect(await readCache("weatherCells", "nope", bundleSchema)).toBeNull();
  });

  it("treats data that no longer matches the schema as a cache miss", async () => {
    await writeCache("weatherCells", "bad", { cellId: 42 });
    expect(await readCache("weatherCells", "bad", bundleSchema)).toBeNull();
  });

  it("reports stale entries as not fresh", async () => {
    await writeCache("weatherCells", "old", { cellId: "old", daily: [] }, {
      fetchedAt: new Date("2026-12-14T00:00:00Z"),
    });
    const entry = await readCache("weatherCells", "old", bundleSchema, {
      now: new Date("2026-12-14T03:00:01Z"),
    });
    expect(isFresh(entry!, 3 * 60 * 60 * 1000)).toBe(false);
  });
});
