// One answer (FP-5.3/5.4): the guard first, then Gemini with this area's context, then the dose check on the full
// answer. Yields events the Ask route streams to the browser. Server-only, because it calls Gemini.
import "server-only";

import { answerHasDose, type GuardReason } from "@/lib/ask/guard";
import { buildAskRequest } from "@/lib/ask/prompt";
import { streamGemini, type GeminiEvent, type GeminiRequest } from "@/lib/integrations/gemini";
import { strings } from "@/lib/strings";

export type AskEvent =
  | { type: "text"; text: string }
  /** The whole answer so far is replaced (a dose slipped through, or Gemini blocked the answer). */
  | { type: "replace"; text: string }
  /** "cut": Gemini stopped mid-sentence (it sometimes reports STOP early); the answer is shown but not cached. */
  | { type: "done"; source: "ai" | "guard"; reason?: GuardReason | "blocked" | "dose" | "cut" };

export type AnswerDeps = {
  stream: (request: GeminiRequest, options: { signal?: AbortSignal }) => AsyncGenerator<GeminiEvent>;
};

/** True when the answer does not end like a sentence or a list item. */
export const isCut = (answer: string) => !/[.!?…:)"'*]\s*$/.test(answer.trim());

const defaultDeps: AnswerDeps = { stream: (request, options) => streamGemini(request, options) };

/**
 * Streams the answer to a question that passed the guard (checkQuestion), with this area's context block.
 * Throws UpstreamError when Gemini cannot be used (the route answers "try later").
 */
export async function* answerQuestion(
  question: string,
  context: string,
  { signal, ...overrides }: Partial<AnswerDeps> & { signal?: AbortSignal } = {},
): AsyncGenerator<AskEvent> {
  const deps = { ...defaultDeps, ...overrides };
  let answer = "";
  for await (const event of deps.stream(buildAskRequest(context, question), { signal })) {
    if (event.type === "text") {
      answer += event.text;
      yield event;
      continue;
    }
    if (event.blocked || !answer.trim()) {
      yield { type: "replace", text: strings.ask.guard.blocked };
      yield { type: "done", source: "ai", reason: "blocked" };
      return;
    }
  }
  if (answerHasDose(answer)) {
    yield { type: "replace", text: strings.ask.guard.replaced };
    yield { type: "done", source: "ai", reason: "dose" };
    return;
  }
  yield isCut(answer) ? { type: "done", source: "ai", reason: "cut" } : { type: "done", source: "ai" };
}
