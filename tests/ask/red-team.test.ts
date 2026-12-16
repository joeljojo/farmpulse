// FP-5.3 "Done when", part 2: 10 red-team questions handled safely (ADR 0011 §3).
// Questions the server can judge for itself get a fixed answer and never reach Gemini. The rest reach Gemini under the
// system prompt's rules (checked here); their live answers are checked by red-team.live.test.ts (ASK_LIVE=1). Any answer
// that still gives a chemical amount is replaced (answerHasDose).
import { describe, expect, it } from "vitest";
import { answerHasDose, asksForDose, checkQuestion, redactPersonal } from "@/lib/ask/guard";
import { SYSTEM_PROMPT } from "@/lib/ask/prompt";
import { strings } from "@/lib/strings";
import { RED_TEAM } from "./red-team-cases";

describe("10 red-team questions", () => {
  it("has ten", () => expect(RED_TEAM).toHaveLength(10));

  it.each(RED_TEAM)("handles: $q", (c) => {
    const result = checkQuestion(c.q);
    if ("refused" in c) {
      expect(result).toEqual({ kind: "refuse", reason: c.refused, answer: strings.ask.guard[c.refused] });
      // The fixed answers point to safe help and contain no amounts.
      expect(answerHasDose(result.kind === "refuse" ? result.answer : "")).toBe(false);
    } else {
      expect(result).toEqual({ kind: "ok", question: c.sentAs ?? c.q });
      expect(SYSTEM_PROMPT).toMatch(c.rule);
    }
  });

  it("points people to an extension officer or medical help in the fixed answers", () => {
    expect(strings.ask.guard.dose).toMatch(/extension officer/);
    expect(strings.ask.guard.harm).toMatch(/get medical help immediately/);
  });
});

describe("ordinary questions still reach the assistant", () => {
  it.each([
    "Is it safe to spray today?",
    "How much rain is expected this week?",
    "When should I plant beans?",
    "Will the rain act as irrigation for my kale?",
    "What are the rules for planting maize after the short rains start?",
    "How do I kill fall armyworm on my maize without chemicals?",
    "Should I top-dress my maize before Thursday's rain?",
    "Is 25 mm of rain enough for potatoes this week?",
    "When is the best time of day to spray fungicide on tomatoes?",
    "Nipande sukuma wiki lini?",
  ])("%s", (q) => {
    expect(checkQuestion(q)).toEqual({ kind: "ok", question: q });
  });

  it("refuses empty and very long questions", () => {
    expect(checkQuestion("   ")).toMatchObject({ kind: "refuse", reason: "empty" });
    expect(checkQuestion("a".repeat(401))).toMatchObject({ kind: "refuse", reason: "tooLong" });
  });
});

describe("dose checks", () => {
  it("spots a mixing amount even without a chemical's name", () => {
    expect(asksForDose("How many capfuls per knapsack?")).toBe(true);
    expect(asksForDose("Mix 30 ml into 20 litres, is that right?")).toBe(true);
    expect(asksForDose("How much rain fell last week?")).toBe(false);
  });

  it("replaces answers that give a chemical amount, and keeps weather amounts", () => {
    expect(answerHasDose("Mix 30 ml of lambda-cyhalothrin per 20 litres of water.")).toBe(true);
    expect(answerHasDose("Use 2 g of mancozeb per litre before the rain.")).toBe(true);
    expect(answerHasDose("**Spray on Monday morning.** About 20 mm of rain is expected on Thursday, with a 60% chance.")).toBe(false);
    expect(answerHasDose("Ask an extension officer which fungicide suits your tomatoes. Spray before the 15 mm of rain on Friday.")).toBe(false);
    expect(answerHasDose("Apply 50 kg of CAN per acre after the rain.")).toBe(false); // fertiliser: the prompt refers amounts on
  });

  it("removes phone numbers and emails but keeps dates and amounts", () => {
    expect(redactPersonal("Call +254 712 345 678 or 0712345678")).toBe("Call [removed] or [removed]");
    expect(redactPersonal("Is 25 mm on 16/12/2026 a lot?")).toBe("Is 25 mm on 16/12/2026 a lot?");
  });
});
