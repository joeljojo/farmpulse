// FP-2.2 on the Firestore emulator: a full 552-hour bundle is stored in weatherCells/{cellId} and served from there.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/firebase/admin";
import { forecast } from "@/lib/integrations/open-meteo";
import { getWeather } from "@/lib/weather/get-weather";
import { clearEmulator } from "../firebase/emulator";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"),
  "utf8",
);
const CELL_ID = "-0.9_36.8";
const T0 = new Date("2026-12-16T06:00:00Z");
const HOUR = 60 * 60 * 1000;

beforeEach(clearEmulator);
afterAll(clearEmulator);

describe("getWeather on the emulator", () => {
  it("fetches once, stores the bundle, then serves it from Firestore until it is 3 h old", async () => {
    const fetchForecast = vi.fn((cell: { lat: number; lon: number }, now: Date) =>
      forecast(cell, { fetchImpl: async () => new Response(FIXTURE), now }),
    );

    const [a, b] = await Promise.all([
      getWeather(CELL_ID, { fetchForecast, now: () => T0 }),
      getWeather(CELL_ID, { fetchForecast, now: () => T0 }),
    ]);
    expect(fetchForecast).toHaveBeenCalledOnce();
    expect(a).toBe(b);

    const snap = await getDb().collection("weatherCells").doc(CELL_ID).get();
    expect(snap.exists).toBe(true);
    expect(snap.data()?.data.hourly).toHaveLength(552);

    const later = await getWeather(CELL_ID, { fetchForecast, now: () => new Date(T0.getTime() + 2 * HOUR) });
    expect(later.source).toBe("cache");
    expect(later.ageMs).toBe(2 * HOUR);
    expect(later.bundle).toEqual(a.bundle);
    expect(fetchForecast).toHaveBeenCalledOnce();

    const stale = await getWeather(CELL_ID, { fetchForecast, now: () => new Date(T0.getTime() + 3 * HOUR) });
    expect(stale.source).toBe("upstream");
    expect(fetchForecast).toHaveBeenCalledTimes(2);
  });
});
