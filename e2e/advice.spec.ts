// FP-3.5 "Done when": the advice page as in the mockup, at 390 px and 1440 px (both Playwright projects).
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_GN = "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const STATUS = /^(Good|Caution|Avoid)$/;
// A navigation renders the advice again on the server; in dev mode under parallel tests that can take a while.
const NAV = { timeout: 45_000 };

async function openAdvice(page: Page, url = URL_GN) {
  await page.goto(url);
  await expect(page.getByTestId("advice")).toBeVisible({ timeout: 60_000 });
}

test("shows today, the four farm jobs, rain, soil and the comparisons", async ({ page }) => {
  await openAdvice(page);

  await expect(page.getByTestId("today-verdict")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();
  for (const job of ["plant", "irrigate", "spray", "harvest"]) {
    const card = page.getByTestId(`job-${job}`);
    await expect(card).toBeVisible();
    await expect(card.locator("span").filter({ hasText: STATUS }).first()).toBeVisible();
    await expect(card).toHaveAttribute("data-status", /^(good|caution|avoid)$/);
  }
  await expect(page.getByTestId("job-fertilise")).toBeVisible();

  await expect(page.getByRole("heading", { name: "Rain in the next 16 days" })).toBeVisible();
  await expect(page.getByTestId("rain-caption")).toContainText("mm of rain is expected in the next 16 days");
  await expect(page.getByRole("heading", { name: "Soil wetness" })).toBeVisible();
  await expect(page.getByTestId("soil-caption")).not.toBeEmpty();
  await expect(page.getByTestId("compare-table").getByRole("rowheader")).toHaveText([
    "Rain",
    "Rainy days",
    "Hottest day",
    "Coldest night",
  ]);
  await expect(page.getByRole("heading", { name: "Season so far" })).toBeVisible();

  // Every chart has a table view (spec 1.7).
  const tableViews = page.getByText("Table view", { exact: true });
  expect(await tableViews.count()).toBeGreaterThanOrEqual(1);
  await tableViews.first().click();
  await expect(page.getByRole("table", { name: "Rain in the next 16 days" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Rain in the next 16 days" }).getByRole("row")).toHaveCount(17);
});

test("crop and stage live in the URL", async ({ page }) => {
  await openAdvice(page);

  await page.getByRole("link", { name: "Beans", exact: true }).click();
  await expect(page).toHaveURL(/[?&]crop=beans(&|$)/, NAV);
  await expect(page.getByRole("heading", { name: "Farm jobs this week · beans" })).toBeVisible(NAV);
  await expect(page.getByRole("link", { name: "Beans", exact: true })).toHaveAttribute("aria-current", "true");

  await page.getByLabel("Stage:").selectOption("flowering");
  await expect(page).toHaveURL(/[?&]crop=beans&stage=flowering(&|$)/, NAV);
  await expect(page.getByLabel("Stage:")).toHaveValue("flowering");

  // A reload keeps the choice.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Farm jobs this week · beans" })).toBeVisible();
  await expect(page.getByLabel("Stage:")).toHaveValue("flowering");

  // "Any crop" has no stages (ADR 0008).
  await page.getByRole("link", { name: "Any crop", exact: true }).click();
  await expect(page).toHaveURL(/[?&]crop=any$/, NAV);
  await expect(page.getByRole("heading", { name: "Farm jobs this week · any crop" })).toBeVisible();
  await expect(page.getByLabel("Stage:")).toHaveCount(0);
});

test("an unknown crop falls back to maize", async ({ page }) => {
  await openAdvice(page, `${URL_GN}&crop=cassava&stage=nope`);
  await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();
  await expect(page.getByLabel("Stage:")).toHaveValue("growing");
});

test("a redirect keeps the crop", async ({ page }) => {
  await page.goto("/advice/kiambu/gatundu-north?lat=-0.93&lon=36.81&crop=kale");
  await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8&crop=kale$/);
});

test("nothing scrolls sideways", async ({ page }) => {
  await openAdvice(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`passes axe (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await openAdvice(page);
    await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

// FP-6.3: with reduced motion, nothing animates (spinners included) and the charts draw at once.
test("respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openAdvice(page);
  const moving = await page.evaluate(() =>
    [...document.querySelectorAll("*")].filter((el) => {
      const s = getComputedStyle(el);
      const ms = (v: string) => Math.max(...v.split(",").map((x) => parseFloat(x) * (x.trim().endsWith("ms") ? 1 : 1000)));
      return (s.animationName !== "none" && (ms(s.animationDuration) > 1 || s.animationIterationCount === "infinite")) || ms(s.transitionDuration) > 1;
    }).length,
  );
  expect(moving).toBe(0);
});

// UAT-FP-18: keyboard only. Tab reaches every control on the page, and each one shows where the focus is.
test("every control is reachable with Tab and shows visible focus", async ({ page }) => {
  await openAdvice(page);
  await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();
  const controls = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]")]
      .filter((el) => el.tabIndex >= 0 && !el.hasAttribute("disabled") && el.getClientRects().length > 0)
      .filter((el) => getComputedStyle(el).visibility !== "hidden").length,
  );
  const reached = new Set<string>();
  const unmarked: string[] = [];
  for (let i = 0; i < controls + 5; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const visible = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
      const path: string[] = [];
      for (let n: Element | null = el; n && n !== document.body; n = n.parentElement)
        path.unshift(`${n.tagName}${n.parentElement ? `:${[...n.parentElement.children].indexOf(n)}` : ""}`);
      return { key: path.join(">"), label: (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 40), visible };
    });
    if (!info) continue;
    reached.add(info.key);
    if (!info.visible) unmarked.push(info.label);
  }
  expect(unmarked, `no visible focus on: ${unmarked.join(", ")}`).toEqual([]);
  expect(reached.size).toBeGreaterThanOrEqual(controls);
});
