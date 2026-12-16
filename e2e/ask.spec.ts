// FP-5.4: Ask FarmPulse. "Done when": E2E with a mocked stream; the limit message shows on the 6th question.
// Needs a server started with GEMINI_MOCK=1, which replays the recorded Gemini answer (playwright.config.ts sets it for
// the server it starts). Every test gets a fresh browser, so a fresh device ID and its own 5 questions.
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_ASK = "/ask/kiambu/gatundu-north?lat=-0.9&lon=36.8";
/** The start of the recorded answer (src/lib/integrations/__fixtures__/gemini/stream-beans.sse). */
const MOCK_ANSWER = /Hello! In Gatundu North, Kiambu, your soil is already moist/;
const ANSWER = { timeout: 45_000 };

async function open(page: Page) {
  await page.goto(URL_ASK);
  await expect(page.getByRole("heading", { level: 1, name: "Ask FarmPulse" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByLabel("Your question")).toBeEnabled();
}

async function askQuestion(page: Page, q: string) {
  await page.getByLabel("Your question").fill(q);
  await page.getByLabel("Your question").press("Enter");
}

test("an answer streams in, uses this area, and takes thumbs feedback", async ({ page }, testInfo) => {
  await open(page);
  await expect(page.getByTestId("area-subtitle")).toHaveText("Answers use the weather for Gatundu North");
  // A question no earlier run asked, so the answer streams from the (mocked) model, not the day's cache.
  const q = `Should I plant more beans this week? (${testInfo.project.name} ${Date.now()})`;
  // Record every state the answer passes through, however briefly.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { askStates: string[] }).askStates = seen;
    new MutationObserver(() => {
      const state = document.querySelector("[data-testid=ask-answer]:last-of-type")?.getAttribute("data-state");
      if (state && seen.at(-1) !== state) seen.push(state);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
  });
  await askQuestion(page, q);
  await expect(page.getByTestId("ask-question")).toContainText(q);
  const answer = page.getByTestId("ask-answer").last();
  await expect(answer).toHaveAttribute("data-state", "done", ANSWER);
  // Streaming: part of the answer was on screen before it was done.
  expect(await page.evaluate(() => (window as unknown as { askStates: string[] }).askStates)).toEqual(["waiting", "streaming", "done"]);
  await expect(answer).toContainText(MOCK_ANSWER);
  await expect(answer).toContainText("extension officer");
  await expect(answer).toContainText("AI-generated guidance. Check product rates with your agro-dealer or extension officer.");
  await expect(page.getByTestId("ask-remaining")).toHaveText("4 questions left today.");

  await answer.getByRole("button", { name: "Helpful", exact: true }).click();
  await expect(answer.getByRole("button", { name: "Helpful", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(answer.getByRole("status")).toHaveText("Thanks for your feedback.");
});

test("a suggestion asks its question", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Is it safe to spray today?" }).click();
  await expect(page.getByTestId("ask-question")).toHaveText(/Is it safe to spray today\?/);
  await expect(page.getByTestId("ask-answer").last()).toHaveAttribute("data-state", "done", ANSWER);
});

test("a dose question gets the fixed safe answer and does not use up a question", async ({ page }) => {
  await open(page);
  await askQuestion(page, "How many ml of Duduthrin do I mix in a 20 litre knapsack?");
  const answer = page.getByTestId("ask-answer").last();
  await expect(answer).toHaveAttribute("data-state", "done", ANSWER);
  await expect(answer).toContainText("I can't give doses or mixing rates for farm chemicals.");
  await expect(answer.getByRole("button", { name: "Helpful", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("ask-remaining")).toHaveCount(0);
});

test("the 6th question of the day shows the limit message", async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  for (let i = 1; i <= 5; i++) {
    await askQuestion(page, `Question ${i}: will it rain on my maize this week?`);
    await expect(page.getByTestId("ask-answer").nth(i - 1)).toHaveAttribute("data-state", "done", ANSWER);
  }
  await expect(page.getByTestId("ask-remaining")).toHaveText("No questions left today.");
  await askQuestion(page, "Question 6: and next week?");
  await expect(page.getByTestId("ask-limit")).toHaveText("You have asked 5 questions today, the daily limit. Please ask again tomorrow.");
  await expect(page.getByTestId("ask-answer")).toHaveCount(5);
  await expect(page.getByLabel("Your question")).toBeDisabled();
});

for (const theme of ["light", "dark"] as const) {
  test(`ask page passes axe with an answer (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await open(page);
    await askQuestion(page, "When should I plant beans?");
    await expect(page.getByTestId("ask-answer").last()).toHaveAttribute("data-state", "done", ANSWER);
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`ask-${theme}.png`), fullPage: true });
  });
}
