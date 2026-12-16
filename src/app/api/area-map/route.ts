// GET /api/area-map — county rain values and ranks for the next 7 and 16 days (spec 2.8, FP-4.3).
// Rate-limited like /api/weather; answers the CDN already holds do not count.
import { NextResponse, type NextRequest } from "next/server";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import { checkRateLimit, clientIp } from "@/lib/firebase/rate-limit";
import { getAreaMap } from "@/lib/map/area-map";

export async function GET(request: NextRequest) {
  const limit = await checkRateLimit("weather", clientIp(request.headers));
  if (!limit.ok) return tooManyRequests(limit, "weather");

  const result = await getAreaMap();
  if (!result) return NextResponse.json({ error: "The county rain map is unavailable right now" }, { status: 503 });
  // The map changes once a day: let the CDN keep it for an hour (a stale copy for a minute).
  const sMaxAge = result.source === "stale" ? 60 : 3600;
  return NextResponse.json(
    { ...result.map, fetchedAt: result.fetchedAt.toISOString() },
    { headers: { "Cache-Control": `public, max-age=0, s-maxage=${sMaxAge}` } },
  );
}
