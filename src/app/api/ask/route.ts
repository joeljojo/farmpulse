// POST /api/ask — a streamed answer from Ask FarmPulse (spec 2.8, FP-5.4, ADR 0011 §3–4).
// Order: validate → guard (fixed answers are free) → daily limits (per IP, then per device) → the day's cached answer
// → this area's weather and advice → Gemini. Events go out as server-sent events. The question and answer are saved
// for feedback without location, IP or device; the IP and device ID are only ever hashed for counting.
import { NextResponse, type NextRequest } from "next/server";
import { buildAdvice, TodayMissingError } from "@/lib/advice/advice";
import { cellId } from "@/lib/advice/grid";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import { answerQuestion } from "@/lib/ask/answer";
import { askGemini } from "@/lib/ask/gemini-stream";
import { checkQuestion } from "@/lib/ask/guard";
import { buildContext, PROMPT_VERSION } from "@/lib/ask/prompt";
import { answerKey, readCachedAnswer, saveFeedbackRecord, writeCachedAnswer, type FeedbackRecord } from "@/lib/ask/store";
import { checkRateLimit, clientIp, deviceSubject } from "@/lib/firebase/rate-limit";
import { findSubcounty } from "@/lib/places/area";
import { askRequestSchema, type AskStreamEvent } from "@/lib/schemas/ask";
import { strings } from "@/lib/strings";
import { loadAreaWeather } from "@/lib/weather/area-weather";
import { peekNormals } from "@/lib/weather/normals";
import { getRecentRain } from "@/lib/weather/recent-rain";

const t = strings.ask;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function sse(produce: (send: (event: AskStreamEvent) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AskStreamEvent) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        await produce(send);
      } catch (error) {
        console.error("POST /api/ask: answer failed", message(error));
        send({ type: "error", message: t.unavailable });
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

/** Saves the question and answer for feedback; null (no thumbs) if Firestore fails. */
async function feedbackId(record: FeedbackRecord): Promise<string | null> {
  try {
    return await saveFeedbackRecord(record);
  } catch (error) {
    console.warn("aiFeedback: save failed", message(error));
    return null;
  }
}

const unavailable = () => NextResponse.json({ error: t.unavailable }, { status: 503, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const parsed = askRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid question" }, { status: 400 });
  const { county, subcounty, lat, lon, crop, stage, question, deviceId } = parsed.data;
  const place = await findSubcounty(county, subcounty);
  if (!place) return NextResponse.json({ error: "Unknown area" }, { status: 404 });

  // Fixed answers cost nothing and do not use up a question.
  const checked = checkQuestion(question);
  if (checked.kind === "refuse") {
    return sse(async (send) => {
      send({ type: "meta", remaining: null });
      send({ type: "text", text: checked.answer });
      send({ type: "done", id: null, source: "guard", reason: checked.reason });
    });
  }

  const ipLimit = await checkRateLimit("askIp", clientIp(request.headers));
  if (!ipLimit.ok) return tooManyRequests(ipLimit, "askNetwork");
  const deviceLimit = await checkRateLimit("ask", deviceSubject(deviceId));
  if (!deviceLimit.ok) return tooManyRequests(deviceLimit, "ask");
  const remaining = Number.isFinite(deviceLimit.remaining) ? deviceLimit.remaining : null;

  const now = new Date();
  const cell = cellId(lat, lon);
  const key = answerKey({ promptVersion: PROMPT_VERSION, cellId: cell, crop, stage, question: checked.question, now });
  const cached = await readCachedAnswer(key, now).catch((error: unknown) => {
    console.warn("aiAnswers: read failed", message(error));
    return null;
  });
  if (cached) {
    return sse(async (send) => {
      send({ type: "meta", remaining });
      send({ type: "text", text: cached });
      const id = await feedbackId({ question: checked.question, answer: cached, source: "cache", flag: null, promptVersion: PROMPT_VERSION });
      send({ type: "done", id, source: "cache" });
    });
  }

  const weather = await loadAreaWeather(cell);
  if (weather.kind !== "ok") return unavailable();
  const [normals, recentRain] = await Promise.all([peekNormals(cell).catch(() => null), getRecentRain(cell).catch(() => null)]);
  let context: string;
  try {
    const advice = buildAdvice({ bundle: weather.result.bundle, now, crop, stage, normals, recentRain });
    context = buildContext({ area: { subcounty: place.name, county: place.county }, advice, bundle: weather.result.bundle });
  } catch (error) {
    if (error instanceof TodayMissingError) return unavailable();
    throw error;
  }

  return sse(async (send) => {
    send({ type: "meta", remaining });
    let answer = "";
    let reason: string | undefined;
    for await (const event of answerQuestion(checked.question, context, { stream: askGemini, signal: request.signal })) {
      if (event.type === "text") {
        answer += event.text;
        send(event);
      } else if (event.type === "replace") {
        answer = event.text;
        send(event);
      } else {
        reason = event.reason;
      }
    }
    // Only complete answers are reused; a replaced or cut answer is asked afresh next time.
    if (!reason) {
      await writeCachedAnswer(key, answer, now).catch((error: unknown) => console.warn("aiAnswers: write failed", message(error)));
    }
    const id = await feedbackId({ question: checked.question, answer, source: "ai", flag: reason ?? null, promptVersion: PROMPT_VERSION });
    send({ type: "done", id, source: "ai", reason });
  });
}
