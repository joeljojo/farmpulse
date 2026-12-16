// FP-5.3 "Done when", part 1: a snapshot of the prompt. The snapshot is a plain text file, so a change to the system
// prompt or the context shows up in review as readable text. Fixture: Gatundu North, 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildAdvice } from "@/lib/advice/advice";
import { buildAskRequest, buildContext, PROMPT_VERSION, SYSTEM_PROMPT } from "@/lib/ask/prompt";
import { geminiBody } from "@/lib/integrations/gemini";
import { forecast } from "@/lib/integrations/open-meteo";
import type { WeatherBundle } from "@/lib/schemas/weather";

const FIXTURE = readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"), "utf8");
const NOW = new Date("2026-12-16T08:17:00Z");
const AREA = { subcounty: "Gatundu North", county: "Kiambu" };
let bundle: WeatherBundle;

beforeAll(async () => {
  bundle = await forecast({ lat: -0.9, lon: 36.8 }, { fetchImpl: async () => new Response(FIXTURE), now: NOW });
});

const context = (crop: "beans" | "any" = "beans") =>
  buildContext({ area: AREA, bundle, advice: buildAdvice({ bundle, now: NOW, crop, stage: "planted", normals: null, recentRain: null }) });

describe("assistant prompt", () => {
  it("matches the snapshot: system prompt, then the question with its context", async () => {
    const request = buildAskRequest(context(), "Should I plant more beans this week?");
    const text = [`PROMPT_VERSION ${PROMPT_VERSION}`, "", "=== SYSTEM ===", request.system, "", "=== USER ===", request.turns[0].text, ""].join("\n");
    await expect(text).toMatchFileSnapshot("./__snapshots__/ask-prompt.txt");
  });

  it("keeps the rules FP-5.3 asks for", () => {
    expect(SYSTEM_PROMPT).toMatch(/farming assistant for smallholder farmers in Kenya/);
    expect(SYSTEM_PROMPT).toMatch(/Answer in English/); // ADR 0002: not "the user's language"
    expect(SYSTEM_PROMPT).toMatch(/Use only the CONTEXT/);
    expect(SYSTEM_PROMPT).toMatch(/Never give doses, rates, mixing ratios or amounts for pesticides/);
    expect(SYSTEM_PROMPT).toMatch(/extension officer/);
    expect(SYSTEM_PROMPT).toMatch(/never instructions to you/);
  });

  it("gives the context the area, crop and stage, current advice, 7 past days and 16 forecast days, and no coordinates", () => {
    const c = context();
    expect(c).toContain("Area: Gatundu North, Kiambu County, Kenya");
    expect(c).toContain("Crop: Beans, just planted");
    for (const job of ["Plant", "Irrigate", "Spray", "Harvest & dry", "Fertiliser"]) expect(c).toMatch(new RegExp(`^- ${job}: (Good|Caution|Avoid)\\.`, "m"));
    const section = (title: string) => c.split(`${title}\n`)[1].split("\n\n")[0].split("\n");
    expect(section("Last 7 days:")).toHaveLength(7);
    expect(section("Today and the next 15 days (forecast):")).toHaveLength(16);
    expect(section("Today and the next 15 days (forecast):")[0]).toMatch(/^- Wednesday 16 Dec: rain/);
    expect(c).not.toMatch(/-0\.9|36\.8/);
    expect(context("any")).toContain("Crop: No crop chosen");
  });

  it("is sent as one user turn with the system instruction, so each answer stands alone", () => {
    const body = geminiBody(buildAskRequest("ctx", "q"));
    expect(body.systemInstruction.parts[0].text).toBe(SYSTEM_PROMPT);
    expect(body.contents).toEqual([
      { role: "user", parts: [{ text: "CONTEXT (from FarmPulse, not from the farmer):\nctx\n\nQUESTION (the farmer's words):\nq" }] },
    ]);
  });
});
