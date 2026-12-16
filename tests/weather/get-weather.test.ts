// FP-2.2 "Done when": two parallel requests trigger one upstream call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cellId, parseCellId } from "@/lib/advice/grid";
import type { CacheEntry } from "@/lib/firebase/cache";
import { forecast } from "@/lib/integrations/open-meteo";
import type { WeatherBundle } from "@/lib/schemas/weather";
import { getWeather, InvalidCellError, WEATHER_MAX_AGE_MS, type WeatherDeps } from "@/lib/weather/get-weather";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"),
  "utf8",
);
const CELL_ID = "-0.9_36.8";
const NOW = new Date("2026-12-16T09:00:00Z");
const HOUR = 60 * 60 * 1000;
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

const bundleAt = (fetchedAt: Date, cell = { lat: -0.9, lon: 36.8 }) =>
  forecast(cell, { fetchImpl: async () => new Response(FIXTURE), now: fetchedAt });

/** An in-memory weatherCells collection with Firestore-like latency. */
function fakeDeps(seed?: { bundle: WeatherBundle; fetchedAt: Date }) {
  const store = new Map<string, { bundle: WeatherBundle; fetchedAt: Date }>();
  if (seed) store.set(CELL_ID, seed);
  const deps = {
    read: vi.fn(async (id: string, now: Date): Promise<CacheEntry<WeatherBundle> | null> => {
      await tick();
      const hit = store.get(id);
      return hit ? { data: hit.bundle, fetchedAt: hit.fetchedAt, ageMs: now.getTime() - hit.fetchedAt.getTime() } : null;
    }),
    write: vi.fn(async (id: string, bundle: WeatherBundle, fetchedAt: Date) => {
      await tick();
      store.set(id, { bundle, fetchedAt });
    }),
    fetchForecast: vi.fn(async (cell: { lat: number; lon: number }, now: Date) => {
      await tick();
      return bundleAt(now, cell);
    }),
    now: () => NOW,
  } satisfies WeatherDeps;
  return { deps, store };
}

afterEach(() => vi.restoreAllMocks());

describe("getWeather (cache layer)", () => {
  it("two parallel requests for a cold cell trigger one upstream call", async () => {
    const { deps, store } = fakeDeps();
    const [a, b] = await Promise.all([getWeather(CELL_ID, deps), getWeather(CELL_ID, deps)]);

    expect(deps.fetchForecast).toHaveBeenCalledOnce();
    expect(deps.fetchForecast).toHaveBeenCalledWith({ lat: -0.9, lon: 36.8 }, NOW);
    expect(deps.write).toHaveBeenCalledOnce();
    expect(a).toBe(b);
    expect(a).toMatchObject({ source: "upstream", ageMs: 0, fetchedAt: NOW });
    expect(store.get(CELL_ID)?.bundle.cellId).toBe(CELL_ID);
  });

  it("ten parallel requests across two cells make one call per cell", async () => {
    const { deps } = fakeDeps();
    const ids = Array.from({ length: 10 }, (_, i) => (i % 2 ? CELL_ID : "-1.0_36.9"));
    const results = await Promise.all(ids.map((id) => getWeather(id, deps)));
    expect(deps.fetchForecast).toHaveBeenCalledTimes(2);
    expect(new Set(results.map((r) => r.bundle.cellId))).toEqual(new Set([CELL_ID, "-1.0_36.9"]));
  });

  it("serves a copy younger than 3 h from the cache without calling Open-Meteo", async () => {
    const fetchedAt = new Date(NOW.getTime() - 2 * HOUR);
    const { deps } = fakeDeps({ bundle: await bundleAt(fetchedAt), fetchedAt });
    const result = await getWeather(CELL_ID, deps);
    expect(deps.fetchForecast).not.toHaveBeenCalled();
    expect(result).toMatchObject({ source: "cache", ageMs: 2 * HOUR, fetchedAt });
  });

  it("refetches and overwrites a copy that is 3 h old or more", async () => {
    const fetchedAt = new Date(NOW.getTime() - WEATHER_MAX_AGE_MS);
    const { deps, store } = fakeDeps({ bundle: await bundleAt(fetchedAt), fetchedAt });
    const result = await getWeather(CELL_ID, deps);
    expect(deps.fetchForecast).toHaveBeenCalledOnce();
    expect(result.source).toBe("upstream");
    expect(store.get(CELL_ID)?.fetchedAt).toEqual(NOW);
  });

  it("reads the cache again once the shared request has finished", async () => {
    const { deps } = fakeDeps();
    await getWeather(CELL_ID, deps);
    const second = await getWeather(CELL_ID, deps);
    expect(deps.fetchForecast).toHaveBeenCalledOnce();
    expect(second.source).toBe("cache");
  });

  it("still answers when Firestore cannot be read or written", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps } = fakeDeps();
    deps.read.mockRejectedValueOnce(new Error("unavailable"));
    deps.write.mockRejectedValueOnce(new Error("unavailable"));
    await expect(getWeather(CELL_ID, deps)).resolves.toMatchObject({ source: "upstream" });
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it("shares a failure too, then lets the next request try again", async () => {
    const { deps } = fakeDeps();
    deps.fetchForecast.mockRejectedValueOnce(new Error("Open-Meteo down"));
    const both = await Promise.allSettled([getWeather(CELL_ID, deps), getWeather(CELL_ID, deps)]);
    expect(both.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(deps.fetchForecast).toHaveBeenCalledOnce();
    await expect(getWeather(CELL_ID, deps)).resolves.toMatchObject({ source: "upstream" });
  });

  it("refuses anything but a canonical cell id", async () => {
    const { deps } = fakeDeps();
    for (const bad of ["-0.93_36.8", "-0.9,36.8", "-1_36.9", "-0.0_36.8", "91.0_0.0", "../x", ""]) {
      await expect(getWeather(bad, deps)).rejects.toBeInstanceOf(InvalidCellError);
    }
    expect(deps.read).not.toHaveBeenCalled();
  });
});

describe("parseCellId", () => {
  it("round-trips cellId", () => {
    expect(parseCellId("-0.9_36.8")).toEqual({ lat: -0.9, lon: 36.8 });
    expect(parseCellId(cellId(4.8, 34.9))).toEqual({ lat: 4.8, lon: 34.9 });
    expect(parseCellId("0.0_37.0")).toEqual({ lat: 0, lon: 37 });
  });
});
