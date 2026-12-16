// GET /api/weather?cell= — the cached forecast bundle for one 0.1° grid cell (spec 2.8, FP-2.2).
// Rate-limited to 60 requests an hour per visitor (FP-2.4); answers the CDN already holds do not count.
import { NextResponse, type NextRequest } from "next/server";
import { parseCellId } from "@/lib/advice/grid";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import { checkRateLimit, clientIp } from "@/lib/firebase/rate-limit";
import { getWeather, WEATHER_MAX_AGE_MS } from "@/lib/weather/get-weather";

export async function GET(request: NextRequest) {
  const cell = request.nextUrl.searchParams.get("cell") ?? "";
  if (!parseCellId(cell)) {
    return NextResponse.json({ error: 'cell must be a grid cell id such as "-0.9_36.8"' }, { status: 400 });
  }

  const limit = await checkRateLimit("weather", clientIp(request.headers));
  if (!limit.ok) return tooManyRequests(limit, "weather");

  try {
    const { bundle, ageMs, source } = await getWeather(cell);
    // Let the CDN keep the answer for what is left of its 3 hours, at least a minute. A stale copy (Open-Meteo
    // down, FP-2.5) is kept for a minute only, so the fresh forecast replaces it as soon as it is back.
    const fresh = source === "stale" ? 60 : Math.max(60, Math.floor((WEATHER_MAX_AGE_MS - ageMs) / 1000));
    return NextResponse.json(bundle, {
      headers: { "Cache-Control": `public, max-age=0, s-maxage=${fresh}` },
    });
  } catch (error) {
    console.error("GET /api/weather failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Weather is unavailable right now" }, { status: 503 });
  }
}
