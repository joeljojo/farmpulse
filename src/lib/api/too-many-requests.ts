// The 429 answer for a rate-limited API request (FP-2.4): a friendly message from messages/en.json, Retry-After,
// and no-store so the CDN never serves one visitor's 429 to everyone else.
import { NextResponse } from "next/server";
import { fill, strings } from "@/lib/strings";

type Limited = { ok: false; retryAfterS: number };

export function tooManyRequests({ retryAfterS }: Limited, kind: "weather" | "ask" | "askNetwork"): NextResponse {
  const minutes = Math.ceil(retryAfterS / 60);
  const message =
    kind === "ask"
      ? strings.rateLimit.ask
      : kind === "askNetwork"
        ? strings.rateLimit.askNetwork
        : minutes <= 1
        ? strings.rateLimit.minute
        : fill(strings.rateLimit.weather, { minutes });
  return NextResponse.json(
    { error: message, retryAfterSeconds: retryAfterS },
    { status: 429, headers: { "Retry-After": String(retryAfterS), "Cache-Control": "no-store" } },
  );
}
