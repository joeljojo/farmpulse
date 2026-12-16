// FP-4.3 on the Firestore emulator: the cron job stores areaMaps/latest and logs the run in jobRuns; the page then
// reads the one stored document.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/firebase/admin";
import { countyRain } from "@/lib/integrations/open-meteo";
import { getAreaMap, runAreaMapJob, type CountyPoint } from "@/lib/map/area-map";
import { jobRunSchema } from "@/lib/schemas/area-map";
import { clearEmulator } from "../firebase/emulator";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/county-rain-47.json"),
  "utf8",
);
const fetchRain = (points: CountyPoint[]) => countyRain(points, { fetchImpl: async () => new Response(FIXTURE) });

beforeEach(clearEmulator);
afterAll(clearEmulator);

describe("area map on the emulator", () => {
  it("cron stores the map and logs the run; the page reads it back without calling Open-Meteo", async () => {
    const run = await runAreaMapJob({ fetchRain });
    expect(run.ok).toBe(true);

    const db = getDb();
    expect((await db.collection("areaMaps").doc("latest").get()).exists).toBe(true);
    const logs = await db.collection("jobRuns").get();
    expect(logs.size).toBe(1);
    expect(jobRunSchema.parse(logs.docs[0].data().data)).toEqual(run);

    const noFetch = vi.fn(fetchRain);
    const result = await getAreaMap({ fetchRain: noFetch });
    expect(result?.source).toBe("cache");
    expect(result?.map.counties).toHaveLength(47);
    expect(noFetch).not.toHaveBeenCalled();
  });
});
