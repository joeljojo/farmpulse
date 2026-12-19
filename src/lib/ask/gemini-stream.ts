// Which Gemini the Ask route uses. GEMINI_MOCK=1 replays the recorded answer (stream-beans.sse) through the real SSE
// parser, slowly, so end-to-end tests see streaming without calling Gemini (FP-5.4 "E2E with mocked stream").
// The mock never runs on Vercel, whatever the variable says.
import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { streamGemini, type GeminiRequest } from "@/lib/integrations/gemini";

export const isGeminiMocked = () => process.env.GEMINI_MOCK === "1" && process.env.VERCEL !== "1";

function mockFetch(): typeof fetch {
  const recorded = readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/gemini/stream-beans.sse"));
  return async () => {
    let i = 0;
    // About 10 chunks, 150 ms apart, with a 3 s pause after the first ("Hello"). On a busy test machine the page can
    // stall for seconds; chunks that queue up meanwhile are read in one go and React shows only the final answer. The
    // pause keeps the half-written answer on screen long enough for the e2e test to see the streaming state.
    const chunk = 400;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (i >= recorded.length) return controller.close();
        await new Promise((resolve) => setTimeout(resolve, i === chunk ? 3000 : 150));
        controller.enqueue(new Uint8Array(recorded.subarray(i, i + chunk)));
        i += chunk;
      },
    });
    return new Response(body, { headers: { "content-type": "text/event-stream" } });
  };
}

export function askGemini(request: GeminiRequest, { signal }: { signal?: AbortSignal }) {
  if (!isGeminiMocked()) return streamGemini(request, { signal });
  return streamGemini(request, {
    signal,
    fetchImpl: mockFetch(),
    env: { GEMINI_API_KEY: "mock", GEMINI_MODEL: "gemini-mock" },
  });
}
