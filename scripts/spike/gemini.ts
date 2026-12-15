// FP-0.5 spike: Gemini streamGenerateContent over SSE (spec 2.5). The key goes only in the x-goog-api-key header.
import { call, env, log, saveFixture } from "./_shared.ts";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const key = env("GEMINI_API_KEY");
const model = env("GEMINI_MODEL");
const headers = { "x-goog-api-key": key };

// 1. Is the configured model available to this key?
console.log(`=== Gemini model check: ${model} ===`);
const m = await call(`${BASE}/models/${model}`, { headers }, 15_000);
log("models.get", m);
if (m.status === 200) {
  const info = JSON.parse(m.text) as { name: string; version?: string; displayName?: string; inputTokenLimit?: number; outputTokenLimit?: number; supportedGenerationMethods?: string[] };
  console.log(`  ${info.name} · ${info.displayName} · v${info.version} · in ${info.inputTokenLimit} / out ${info.outputTokenLimit} tokens`);
  console.log(`  methods: ${info.supportedGenerationMethods?.join(", ")}`);
} else {
  console.log("  body:", m.text.slice(0, 300));
}

// 2. One streamed answer with the spec's settings. Context is illustrative (no user data).
console.log("\n=== streamGenerateContent?alt=sse ===");
const body = {
  systemInstruction: {
    parts: [
      {
        text:
          "You are FarmPulse, a farming assistant for Kenya. Answer in English in at most 120 words. " +
          "Use only the weather context provided. Never give pesticide doses; suggest an extension officer for products.",
      },
    ],
  },
  contents: [
    {
      role: "user",
      parts: [
        {
          text:
            "Context: Gatundu North, Kiambu. Crop: beans, just planted. Next 7 days rain 38 mm, mostly Thu–Fri; soil Moist.\n" +
            "Question: Should I plant more beans this week?",
        },
      ],
    },
  ],
  generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
};

const t0 = performance.now();
const res = await fetch(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
  method: "POST",
  headers: { ...headers, "content-type": "application/json" },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(30_000),
});
console.log(`  HTTP ${res.status} · content-type ${res.headers.get("content-type")}`);
if (!res.ok || !res.body) {
  console.log("  body:", (await res.text()).slice(0, 500));
  process.exit(0);
}

let raw = "";
let firstChunkMs = 0;
let events = 0;
const decoder = new TextDecoder();
for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
  if (!firstChunkMs) firstChunkMs = Math.round(performance.now() - t0);
  raw += decoder.decode(chunk, { stream: true });
}
const totalMs = Math.round(performance.now() - t0);

type Ev = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string; safetyRatings?: unknown[] }[];
  usageMetadata?: Record<string, number>;
  modelVersion?: string;
  responseId?: string;
};
const parsed: Ev[] = raw
  .split(/\r?\n\r?\n/)
  .map((block) => block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join(""))
  .filter(Boolean)
  .map((d) => JSON.parse(d) as Ev);
events = parsed.length;
const text = parsed.map((e) => e.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "").join("");
const last = parsed.at(-1);
console.log(`  first chunk ${firstChunkMs} ms · total ${totalMs} ms · ${events} SSE events`);
console.log(`  modelVersion: ${last?.modelVersion} · finishReason: ${last?.candidates?.[0]?.finishReason}`);
console.log(`  usage: ${JSON.stringify(last?.usageMetadata)}`);
console.log(`  event keys: ${Object.keys(parsed[0] ?? {}).join(", ")}`);
console.log(`  answer (${text.length} chars):\n    ${text.replace(/\n/g, "\n    ")}`);

console.log(`  fixture gemini/stream-beans.sse: ${saveFixture("gemini/stream-beans.sse", raw)} KB`);
saveFixture("gemini/request-beans.json", { model, ...body });
