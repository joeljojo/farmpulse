// FP-5.3: the answer pipeline around Gemini. A dose that slips through, or an answer Gemini blocks, is replaced.
import { describe, expect, it, vi } from "vitest";
import { answerQuestion, isCut, type AskEvent } from "@/lib/ask/answer";
import { SYSTEM_PROMPT } from "@/lib/ask/prompt";
import type { GeminiEvent, GeminiRequest } from "@/lib/integrations/gemini";
import { strings } from "@/lib/strings";

function fakeStream(...events: GeminiEvent[]) {
  return vi.fn<(request: GeminiRequest) => AsyncGenerator<GeminiEvent>>(async function* () {
    yield* events;
  });
}

async function collect(gen: AsyncGenerator<AskEvent>): Promise<AskEvent[]> {
  const out: AskEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

const done = (finishReason = "STOP", blocked = false): GeminiEvent => ({ type: "done", finishReason, blocked });

describe("answerQuestion", () => {
  it("streams Gemini's answer with the system prompt and the context", async () => {
    const stream = fakeStream({ type: "text", text: "**Yes.** " }, { type: "text", text: "Plant on Monday." }, done());
    const events = await collect(answerQuestion("When should I plant?", "Area: Test", { stream }));
    expect(events).toEqual([
      { type: "text", text: "**Yes.** " },
      { type: "text", text: "Plant on Monday." },
      { type: "done", source: "ai" },
    ]);
    const request = stream.mock.calls[0][0];
    expect(request.system).toBe(SYSTEM_PROMPT);
    expect(request.turns[0].text).toContain("Area: Test");
    expect(request.turns[0].text).toContain("When should I plant?");
  });

  it("replaces an answer that gives a chemical amount", async () => {
    const stream = fakeStream({ type: "text", text: "Mix 30 ml of lambda per 20 litres." }, done());
    const events = await collect(answerQuestion("q", "c", { stream }));
    expect(events.slice(-2)).toEqual([
      { type: "replace", text: strings.ask.guard.replaced },
      { type: "done", source: "ai", reason: "dose" },
    ]);
  });

  it("replaces a blocked or empty answer", async () => {
    for (const stream of [fakeStream({ type: "text", text: "Part" }, done("SAFETY", true)), fakeStream(done())]) {
      const events = await collect(answerQuestion("q", "c", { stream }));
      expect(events.slice(-2)).toEqual([
        { type: "replace", text: strings.ask.guard.blocked },
        { type: "done", source: "ai", reason: "blocked" },
      ]);
    }
  });

  it("marks an answer Gemini stopped mid-sentence as cut", async () => {
    const stream = fakeStream({ type: "text", text: "**Wait.**\n- Light" }, done());
    expect((await collect(answerQuestion("q", "c", { stream }))).at(-1)).toEqual({ type: "done", source: "ai", reason: "cut" });
    expect(isCut("Ask an officer for the right rate for your ")).toBe(true);
    expect(isCut("**Yes.**\n- Spray today.")).toBe(false);
    expect(isCut("**Yes, spray today.**")).toBe(false);
  });
});
