// GET /api/cron/area-map — the daily county rain map (spec 2.8, FP-4.3). Called by Vercel Cron once a day with
// Authorization: Bearer ${CRON_SECRET}; anything else gets 401. Every run is logged in Firestore jobRuns.
import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/lib/api/cron-auth";
import { runAreaMapJob } from "@/lib/map/area-map";

export async function GET(request: NextRequest) {
  if (!isCronRequest(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const run = await runAreaMapJob();
  return NextResponse.json(run, { status: run.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } });
}
