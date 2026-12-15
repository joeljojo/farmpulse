// GET /api/places?q= — search suggestions: bundled sub-counties + Open-Meteo geocoding (spec 2.8, FP-1.3).
import { NextResponse, type NextRequest } from "next/server";
import { searchPlaces } from "@/lib/places/search";
import { placesQuerySchema, type PlacesResponse } from "@/lib/schemas/places";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

export async function GET(request: NextRequest) {
  const parsed = placesQuerySchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? "" });
  if (!parsed.success) {
    return NextResponse.json({ error: "q must be 2 to 60 letters, digits or spaces" }, { status: 400 });
  }

  const { results, complete } = await searchPlaces(parsed.data.q);
  // Same query, same answer: the CDN keeps it for 30 days (spec 2.5). A partial answer only for a minute.
  const cache = complete
    ? `public, max-age=3600, s-maxage=${THIRTY_DAYS}, stale-while-revalidate=86400`
    : "public, max-age=0, s-maxage=60";
  return NextResponse.json({ results } satisfies PlacesResponse, { headers: { "Cache-Control": cache } });
}
