// Weather for a page (FP-2.5): never throws, so an Open-Meteo or Firestore outage cannot crash the page.
import "server-only";

import { getWeather, type WeatherDeps, type WeatherResult } from "@/lib/weather/get-weather";

export type AreaWeather = { kind: "ok"; result: WeatherResult } | { kind: "unavailable" };

export async function loadAreaWeather(cellId: string, deps: Partial<WeatherDeps> = {}): Promise<AreaWeather> {
  try {
    return { kind: "ok", result: await getWeather(cellId, deps) };
  } catch (error) {
    console.error(`weather for ${cellId} unavailable`, error instanceof Error ? error.message : error);
    return { kind: "unavailable" };
  }
}
