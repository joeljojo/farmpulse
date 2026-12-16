// POST /api/ask/feedback — thumbs up or down on an answer (FP-5.4). Only updates an answer the server saved; the id
// is a random UUID from the answer stream. Nothing about the visitor is stored.
import { NextResponse, type NextRequest } from "next/server";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import { setThumbs } from "@/lib/ask/store";
import { checkRateLimit, clientIp } from "@/lib/firebase/rate-limit";
import { feedbackRequestSchema } from "@/lib/schemas/ask";

export async function POST(request: NextRequest) {
  const parsed = feedbackRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });

  const limit = await checkRateLimit("weather", clientIp(request.headers));
  if (!limit.ok) return tooManyRequests(limit, "weather");

  try {
    const found = await setThumbs(parsed.data.id, parsed.data.thumbs);
    if (!found) return NextResponse.json({ error: "Unknown answer" }, { status: 404 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("POST /api/ask/feedback failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Feedback could not be saved" }, { status: 503 });
  }
}
