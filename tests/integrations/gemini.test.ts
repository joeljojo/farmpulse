// FP-5.2: Gemini streaming adapter. "Done when": the recorded-stream test passes. The fixture is a real
// streamGenerateContent?alt=sse answer recorded in the FP-0.5 spike.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  geminiBody,
  geminiConfig,
  geminiUrl,
  SAFETY_SETTINGS,
  sseData,
  streamGemini,
  type GeminiEvent,
  type GeminiRequest,
} from "@/lib/integrations/gemini";
import { UpstreamError } from "@/lib/integrations/http";

const DIR = join(process.cwd(), "src/lib/integrations/__fixtures__/gemini");
const RECORDED = readFileSync(join(DIR, "stream-beans.sse"));
const RECORDED_REQUEST = JSON.parse(readFileSync(join(DIR, "request-beans.json"), "utf8")) as {
  systemInstruction: { parts: { text: string }[] };
  contents: { role: "user"; parts: { text: string }[] }[];
  generationConfig: unknown;
};
const ENV = { GEMINI_API_KEY: "test-key-not-real", GEMINI_MODEL: "gemini-3.5-flash-lite" };
const REQUEST: GeminiRequest = {
  system: RECORDED_REQUEST.systemInstruction.parts[0].text,
  turns: [{ role: "user", text: RECORDED_REQUEST.contents[0].parts[0].text }],
};
const ANSWER =
  "Hello! In Gatundu North, Kiambu, your soil is already moist and 38 mm of rain is expected over the next 7 days, mostly on Thursday and Friday. \n\nSince you just planted your beans, the current soil moisture and upcoming rainfall provide good conditions for germination. However, adding more seeds this week might lead to waterlogged soil, increasing the risk of seed rot. It is best to wait until current crops establish. \n\nFor advice on pest management products, please consult a local extension officer.";

/** A response whose body arrives in small, arbitrary chunks, as it does over the network. */
function streamed(bytes: Uint8Array, chunk = 7, init: ResponseInit = {}): Response {
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(i, i + chunk));
      i += chunk;
    },
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" }, ...init });
}

const sse = (...events: object[]) => new TextEncoder().encode(events.map((e) => `data: ${JSON.stringify(e)}\r\n\r\n`).join(""));

async function collect(gen: AsyncGenerator<GeminiEvent>): Promise<GeminiEvent[]> {
  const out: GeminiEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

describe("recorded stream", () => {
  it("yields the recorded answer piece by piece, then why it stopped and the token counts", async () => {
    const fetchImpl = vi.fn(async () => streamed(RECORDED));
    const events = await collect(streamGemini(REQUEST, { fetchImpl, env: ENV }));
    const texts = events.filter((e) => e.type === "text");
    expect(texts.length).toBeGreaterThan(3);
    expect(texts.map((e) => e.text).join("")).toBe(ANSWER);
    expect(events.at(-1)).toEqual({ type: "done", finishReason: "STOP", blocked: false, promptTokens: 88, answerTokens: 106 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("parses the same stream whatever the chunk size", async () => {
    for (const chunk of [1, 64, 100_000]) {
      const data: string[] = [];
      for await (const d of sseData(streamed(RECORDED, chunk).body!)) data.push(d);
      expect(data).toHaveLength(9);
    }
  });
});

describe("request", () => {
  it("posts to streamGenerateContent with SSE, the key in a header, the spec's settings and safety settings", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => streamed(RECORDED));
    await collect(streamGemini(REQUEST, { fetchImpl, env: ENV }));
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse");
    expect(String(url)).not.toContain(ENV.GEMINI_API_KEY);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(ENV.GEMINI_API_KEY);
    const body = JSON.parse(String(init?.body));
    // Same shape as the request recorded in the spike, plus safety settings.
    expect(body).toEqual({ ...RECORDED_REQUEST, model: undefined, safetySettings: SAFETY_SETTINGS });
    expect(body.generationConfig).toEqual({ temperature: 0.3, maxOutputTokens: 600 });
    expect(body.safetySettings.map((s: { category: string }) => s.category)).toEqual([
      "HARM_CATEGORY_HARASSMENT",
      "HARM_CATEGORY_HATE_SPEECH",
      "HARM_CATEGORY_SEXUALLY_EXPLICIT",
      "HARM_CATEGORY_DANGEROUS_CONTENT",
    ]);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends earlier turns in order", () => {
    const body = geminiBody({ system: "s", turns: [{ role: "user", text: "a" }, { role: "model", text: "b" }, { role: "user", text: "c" }] });
    expect(body.contents).toEqual([
      { role: "user", parts: [{ text: "a" }] },
      { role: "model", parts: [{ text: "b" }] },
      { role: "user", parts: [{ text: "c" }] },
    ]);
  });

  it("takes the model from GEMINI_MODEL and refuses to run without a key or with an odd model name", () => {
    expect(geminiConfig(ENV)).toEqual({ apiKey: ENV.GEMINI_API_KEY, model: "gemini-3.5-flash-lite" });
    expect(geminiUrl("gemini-x")).toContain("/models/gemini-x:streamGenerateContent?alt=sse");
    expect(() => geminiConfig({ GEMINI_MODEL: "m" })).toThrow(UpstreamError);
    expect(() => geminiConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "../models/x?" })).toThrow(/not a model name/);
  });
});

describe("failures", () => {
  it("retries once when Gemini is busy, then gives up with the status", async () => {
    const fetchImpl = vi.fn(async () => new Response("busy", { status: 429 }));
    const error = await collect(streamGemini(REQUEST, { fetchImpl, env: ENV, backoffMs: 1 })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).status).toBe(429);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not retry a bad request", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 400 }));
    await expect(collect(streamGemini(REQUEST, { fetchImpl, env: ENV, backoffMs: 1 }))).rejects.toMatchObject({ status: 400 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports a blocked question and a blocked answer as blocked", async () => {
    const prompt = await collect(
      streamGemini(REQUEST, { fetchImpl: async () => streamed(sse({ promptFeedback: { blockReason: "SAFETY" } })), env: ENV }),
    );
    expect(prompt).toEqual([{ type: "done", finishReason: "SAFETY", blocked: true, promptTokens: undefined, answerTokens: undefined }]);
    const answer = await collect(
      streamGemini(REQUEST, {
        fetchImpl: async () =>
          streamed(sse({ candidates: [{ content: { parts: [{ text: "Part" }] } }] }, { candidates: [{ finishReason: "SAFETY" }] })),
        env: ENV,
      }),
    );
    expect(answer.at(-1)).toMatchObject({ type: "done", finishReason: "SAFETY", blocked: true });
  });

  it("gives up after 30 s (here 50 ms) even while the answer is still streaming", async () => {
    const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(sse({ candidates: [{ content: { parts: [{ text: "Slow" }] } }] }));
            init?.signal?.addEventListener("abort", () => controller.error(init.signal!.reason));
          },
        }),
      );
    const error = await collect(streamGemini(REQUEST, { fetchImpl, env: ENV, timeoutMs: 50 })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as Error).message).toMatch(/longer than 30 s/);
  });

  it("rejects an event that is not JSON", async () => {
    const fetchImpl = async () => streamed(new TextEncoder().encode("data: {not json\n\n"));
    await expect(collect(streamGemini(REQUEST, { fetchImpl, env: ENV }))).rejects.toThrow(/not JSON/);
  });
});
