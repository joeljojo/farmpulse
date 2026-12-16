// Gemini adapter (spec 2.5, FP-5.2, ADR 0001 findings 14–17): one streamed answer over server-sent events. Server-only:
// the key goes in the x-goog-api-key header and never reaches the browser or a log. The model comes from GEMINI_MODEL.
// The whole answer must finish within 30 s; one retry when Gemini is busy (429/5xx) before anything has streamed.
import "server-only";

import { z } from "zod";
import { UpstreamError } from "@/lib/integrations/http";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_TIMEOUT_MS = 30_000;
/** Spec 2.5: temperature 0.3, at most 600 output tokens. */
export const GENERATION_CONFIG = { temperature: 0.3, maxOutputTokens: 600 } as const;
/** Block medium-or-higher harm in every category Gemini rates. */
export const SAFETY_SETTINGS = [
  "HARM_CATEGORY_HARASSMENT",
  "HARM_CATEGORY_HATE_SPEECH",
  "HARM_CATEGORY_SEXUALLY_EXPLICIT",
  "HARM_CATEGORY_DANGEROUS_CONTENT",
].map((category) => ({ category, threshold: "BLOCK_MEDIUM_AND_ABOVE" }));

export type GeminiTurn = { role: "user" | "model"; text: string };
export type GeminiRequest = { system: string; turns: readonly GeminiTurn[] };

/** What the stream yields: text as it arrives, then one "done" with why it stopped. */
export type GeminiEvent =
  | { type: "text"; text: string }
  | { type: "done"; finishReason: string; blocked: boolean; promptTokens?: number; answerTokens?: number };

const eventSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() }).loose()).optional() }).loose().optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).loose().optional(),
  usageMetadata: z.object({ promptTokenCount: z.number().optional(), candidatesTokenCount: z.number().optional() }).loose().optional(),
});

/** Finish reasons that mean the answer was stopped for its content, not because it was complete. */
const BLOCKING = new Set(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "OTHER"]);

export function geminiConfig(env: Record<string, string | undefined> = process.env): { apiKey: string; model: string } {
  const apiKey = env.GEMINI_API_KEY?.trim();
  const model = env.GEMINI_MODEL?.trim();
  if (!apiKey || !model) throw new UpstreamError("GEMINI_API_KEY and GEMINI_MODEL must be set");
  if (!/^[\w.-]+$/.test(model)) throw new UpstreamError("GEMINI_MODEL is not a model name");
  return { apiKey, model };
}

export function geminiUrl(model: string): string {
  return `${BASE}/models/${model}:streamGenerateContent?alt=sse`;
}

export function geminiBody({ system, turns }: GeminiRequest) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    safetySettings: SAFETY_SETTINGS,
    generationConfig: GENERATION_CONFIG,
  };
}

/** Splits an SSE byte stream into the JSON of each `data:` event. Handles events split across chunks and CRLF. */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  const reader = body.getReader();
  const flush = function* (final: boolean) {
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = final ? "" : (blocks.pop() ?? "");
    for (const block of blocks) {
      const data = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).replace(/^ /, ""))
        .join("\n");
      if (data.trim()) yield data;
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      yield* flush(false);
    }
    buffer += decoder.decode();
    yield* flush(true);
  } finally {
    reader.releaseLock();
  }
}

export type StreamOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Aborts the call (e.g. the visitor left). */
  signal?: AbortSignal;
  env?: Record<string, string | undefined>;
  backoffMs?: number;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(request: GeminiRequest, signal: AbortSignal, options: StreamOptions): Promise<ReadableStream<Uint8Array>> {
  const { apiKey, model } = geminiConfig(options.env);
  const fetchImpl = options.fetchImpl ?? fetch;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchImpl(geminiUrl(model), {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(geminiBody(request)),
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw timeoutOr(error, signal);
      if (attempt >= 1) throw new UpstreamError("Gemini could not be reached", undefined, true);
      await sleep(options.backoffMs ?? 500);
      continue;
    }
    if (res.ok && res.body) return res.body;
    const retryable = res.status === 429 || res.status >= 500;
    await res.body?.cancel();
    if (!retryable || attempt >= 1) throw new UpstreamError(`Gemini answered ${res.status}`, res.status, retryable);
    await sleep(options.backoffMs ?? 500);
  }
}

function timeoutOr(error: unknown, signal: AbortSignal): unknown {
  const reason = signal.reason as { name?: string } | undefined;
  return reason?.name === "TimeoutError" ? new UpstreamError("Gemini took longer than 30 s", undefined, true) : error;
}

/** Streams one answer. Throws UpstreamError when Gemini cannot be used; the stream itself ends with a "done" event. */
export async function* streamGemini(request: GeminiRequest, options: StreamOptions = {}): AsyncGenerator<GeminiEvent> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  const body = await open(request, signal, options);
  let finishReason = "";
  let blocked = false;
  let promptTokens: number | undefined;
  let answerTokens: number | undefined;
  try {
    for await (const data of sseData(body)) {
      const parsed = eventSchema.safeParse(JSON.parse(data));
      if (!parsed.success) throw new UpstreamError("Gemini sent an event in an unknown shape");
      const event = parsed.data;
      if (event.promptFeedback?.blockReason) {
        finishReason = event.promptFeedback.blockReason;
        blocked = true;
      }
      const candidate = event.candidates?.[0];
      const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? "").join("");
      if (text) yield { type: "text", text };
      if (candidate?.finishReason) {
        finishReason = candidate.finishReason;
        blocked = BLOCKING.has(candidate.finishReason);
      }
      promptTokens = event.usageMetadata?.promptTokenCount ?? promptTokens;
      answerTokens = event.usageMetadata?.candidatesTokenCount ?? answerTokens;
    }
  } catch (error) {
    if (signal.aborted) throw timeoutOr(error, signal);
    if (error instanceof SyntaxError) throw new UpstreamError("Gemini sent an event that is not JSON");
    throw error;
  }
  yield { type: "done", finishReason: finishReason || "UNKNOWN", blocked, promptTokens, answerTokens };
}
