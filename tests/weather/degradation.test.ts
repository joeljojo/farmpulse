// FP-2.5 "Done when": with Open-Meteo failing (MSW fault injection), the page shows the stale banner, or a helpful
// error card when nothing is cached, and nothing crashes. The real adapter, retries included, runs against MSW.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { WeatherStatus } from "@/components/weather/weather-status";
import type { CacheEntry } from "@/lib/firebase/cache";
import { forecast } from "@/lib/integrations/open-meteo";
import type { WeatherBundle } from "@/lib/schemas/weather";
import { loadAreaWeather } from "@/lib/weather/area-weather";
import type { WeatherDeps } from "@/lib/weather/get-weather";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"),
  "utf8",
);
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const CELL_ID = "-0.9_36.8";
const NOW = new Date("2026-12-16T09:00:00Z");
const HOUR = 60 * 60 * 1000;

let upstreamCalls = 0;
const server = setupServer(
  http.get(FORECAST_URL, () => {
    upstreamCalls++;
    return HttpResponse.json(JSON.parse(FIXTURE));
  }),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  upstreamCalls = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** A weatherCells store holding a copy fetched `ageMs` ago, or nothing. The forecast goes through MSW. */
async function deps(ageMs: number | null): Promise<Partial<WeatherDeps>> {
  const fetchedAt = new Date(NOW.getTime() - (ageMs ?? 0));
  const bundle = await forecast({ lat: -0.9, lon: 36.8 }, { fetchImpl: async () => new Response(FIXTURE), now: fetchedAt });
  const entry: CacheEntry<WeatherBundle> | null = ageMs === null ? null : { data: bundle, fetchedAt, ageMs };
  return {
    read: async () => entry,
    write: async () => {},
    fetchForecast: (cell, now) => forecast(cell, { now, backoffMs: 0 }),
    now: () => NOW,
  };
}

const render = async (ageMs: number | null) => {
  const weather = await loadAreaWeather(CELL_ID, await deps(ageMs));
  return { weather, html: renderToStaticMarkup(createElement(WeatherStatus, { weather, retryHref: "/advice/x/y" })) };
};

describe("graceful degradation when Open-Meteo fails", () => {
  it("serves the 5-hour-old copy with an 'updated 5 hours ago' banner when Open-Meteo answers 500", async () => {
    server.use(http.get(FORECAST_URL, () => (upstreamCalls++, new HttpResponse("upstream error", { status: 500 }))));
    const { weather, html } = await render(5 * HOUR);

    expect(upstreamCalls).toBe(3); // first try + 2 retries (spec 2.5)
    expect(weather).toMatchObject({ kind: "ok", result: { source: "stale", ageMs: 5 * HOUR } });
    expect(html).toContain('data-testid="weather-stale"');
    expect(html).toContain('role="status"');
    expect(html).toContain("Weather updated 5 hours ago.");
    expect(html).toContain("It may be out of date.");
  });

  it("also survives a dropped connection", async () => {
    server.use(http.get(FORECAST_URL, () => (upstreamCalls++, HttpResponse.error())));
    const { html } = await render(26 * HOUR);
    expect(html).toContain("Weather updated 1 day ago.");
  });

  it("shows the helpful error card when nothing is cached", async () => {
    server.use(http.get(FORECAST_URL, () => new HttpResponse(null, { status: 503 })));
    const { weather, html } = await render(null);

    expect(weather).toEqual({ kind: "unavailable" });
    expect(html).toContain('data-testid="weather-unavailable"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("Weather is unavailable right now");
    expect(html).toContain('href="/advice/x/y"');
    expect(html).toContain("Try again");
  });

  it("does not serve a copy older than 3 days: its forecast has mostly passed", async () => {
    server.use(http.get(FORECAST_URL, () => new HttpResponse(null, { status: 500 })));
    const { weather } = await render(4 * 24 * HOUR);
    expect(weather).toEqual({ kind: "unavailable" });
  });

  it("rejects a malformed answer the same way, and recovers when Open-Meteo is back", async () => {
    server.use(http.get(FORECAST_URL, () => HttpResponse.json({ latitude: "oops" })));
    expect((await render(4 * HOUR)).weather).toMatchObject({ kind: "ok", result: { source: "stale" } });

    server.resetHandlers();
    const { weather, html } = await render(4 * HOUR);
    expect(weather).toMatchObject({ kind: "ok", result: { source: "upstream", ageMs: 0 } });
    expect(html).toContain("Weather updated just now");
    expect(html).not.toContain("weather-stale");
  });
});
