// GET /api/market?lat=&lon=&market= — the nearest wholesale market's prices and the cross-market comparison (spec 2.8,
// FP-5.1). Coordinates are rounded to the 0.1° grid before use. Rate-limited like /api/weather.
import { NextResponse, type NextRequest } from "next/server";
import { roundToGrid } from "@/lib/advice/grid";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import { checkRateLimit, clientIp } from "@/lib/firebase/rate-limit";
import { getMarketSet } from "@/lib/market/prices";
import { marketView } from "@/lib/market/view";
import { isMarketCode } from "@/lib/places/href";
import { locateQuerySchema } from "@/lib/schemas/geo";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const parsed = locateQuerySchema.safeParse({ lat: params.get("lat") ?? "", lon: params.get("lon") ?? "" });
  const market = params.get("market") ?? undefined;
  if (!parsed.success || (market !== undefined && !isMarketCode(market))) {
    return NextResponse.json({ error: "lat and lon must be decimal degrees; market a WFP market code" }, { status: 400 });
  }

  const limit = await checkRateLimit("weather", clientIp(request.headers));
  if (!limit.ok) return tooManyRequests(limit, "weather");

  const result = await getMarketSet();
  if (!result) return NextResponse.json({ error: "Market prices are unavailable right now" }, { status: 503 });
  const at = { lat: roundToGrid(parsed.data.lat), lon: roundToGrid(parsed.data.lon) };
  const view = marketView(result.set, at, new Date(), market);
  if (!view) return NextResponse.json({ error: "No market has recent prices" }, { status: 404 });
  // Prices change monthly and the record daily: the CDN may keep an answer for an hour.
  return NextResponse.json(
    { ...view, fetchedAt: result.fetchedAt.toISOString() },
    { headers: { "Cache-Control": `public, max-age=0, s-maxage=${result.source === "stale" ? 60 : 3600}` } },
  );
}
