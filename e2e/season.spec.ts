// FP-4.2: the season page as in the mockup: KPIs, the band chart with its plain-language caption, planting windows and
// rainy days per month, each chart with a table view.
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_SEASON = "/season/kiambu/gatundu-north?lat=-0.9&lon=36.8";

async function openSeason(page: Page) {
  await page.goto(URL_SEASON);
  await expect(page.getByTestId("season")).toBeVisible({ timeout: 60_000 });
}

test("shows the season against the normal range, in numbers and words", async ({ page }) => {
  await openSeason(page);
  await expect(page.getByRole("heading", { level: 1, name: "Season outlook" })).toBeVisible();
  await expect(page.getByTestId("area-subtitle")).toHaveText(/^(Short|Long) rains \d{4} · Gatundu North$|^Next: /);
  for (const id of ["kpi-onset", "kpi-rain", "kpi-spell"]) await expect(page.getByTestId(id)).toBeVisible();

  const caption = page.getByTestId("season-caption");
  await expect(caption).toContainText("In plain words:");
  await expect(caption).toContainText(/(less rain than normal|about normal|more rain than normal|usually start|normal .* season brings|working out|not available)/);

  await expect(page.getByTestId("planting-windows").getByRole("listitem")).toHaveCount(5);
  const views = page.getByText("Table view", { exact: true });
  expect(await views.count()).toBeGreaterThanOrEqual(1);
  await views.first().click();
  await expect(page.getByRole("table").first()).toBeVisible();
});

test("the advice page's season card links here, keeping the area", async ({ page }) => {
  await page.goto("/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8");
  await expect(page.getByTestId("advice")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("link", { name: "Details" })).toHaveAttribute(
    "href",
    "/season/kiambu/gatundu-north?lat=-0.9&lon=36.8",
  );
});

for (const theme of ["light", "dark"] as const) {
  test(`season page passes axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto(URL_SEASON);
    await expect(page.getByTestId("season").or(page.getByTestId("weather-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`season-${theme}.png`), fullPage: true });
  });
}
