// GET /api/locate?lat=&lon= — nearest sub-county, county and cellId for rounded coordinates (spec 2.8, FP-1.4).
// The browser rounds to 0.1° before calling; locate() rounds again. Coordinates are never logged or stored.
import { NextResponse, type NextRequest } from "next/server";
import { locate } from "@/lib/advice/locate";
import { locateQuerySchema, type LocateResponse } from "@/lib/schemas/geo";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const parsed = locateQuerySchema.safeParse({ lat: params.get("lat") ?? "", lon: params.get("lon") ?? "" });
  if (!parsed.success) {
    return NextResponse.json({ error: "lat and lon must be decimal degrees" }, { status: 400 });
  }

  const location = await locate(parsed.data.lat, parsed.data.lon);
  // The answer only changes when the bundled boundaries do, and every deploy clears the CDN.
  return NextResponse.json({ location } satisfies LocateResponse, {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000" },
  });
}
