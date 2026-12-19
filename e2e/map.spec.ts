// FP-4.3: the county rain map as in the mockup: Kenya by county with the visitor's area, legend, grid and table views,
// the visitor's county and the wettest / driest lists; the period and view live in the URL.
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_MAP = "/map/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const NAV = { timeout: 45_000 };

async function openMap(page: Page, url = URL_MAP) {
  await page.goto(url);
  await expect(page.getByTestId("area-map")).toBeVisible({ timeout: 90_000 });
}

test("shows the 47 counties, the visitor's county and the extremes", async ({ page }) => {
  await openMap(page);
  await expect(page.getByRole("heading", { level: 1, name: "Rain expected in the next 7 days, by county" })).toBeVisible();
  const map = page.getByTestId("county-map");
  await expect(map).toBeVisible();
  await expect(map).toHaveAttribute("aria-label", /Map of Kenya's 47 counties/);
  await expect(map.locator("path[data-tip]")).toHaveCount(47);
  await expect(map.getByText("Your area: Gatundu North")).toBeVisible();

  await expect(page.getByRole("heading", { name: "Your area: Kiambu" })).toBeVisible();
  await expect(page.getByTestId("your-county")).toContainText(/\d+ mm/);
  // UAT-FP-10: "wetter than N of 46".
  await expect(page.getByTestId("your-county")).toContainText(
    /Wetter than \d+ of the other 46 counties|Wetter than all 46 other counties|Not wetter than any other county/,
  );
  await expect(page.getByTestId("wettest").getByRole("listitem")).toHaveCount(5);
  await expect(page.getByTestId("driest").getByRole("listitem")).toHaveCount(5);
  await expect(page.getByTestId("map-caption")).toContainText("Most rain is expected in");
});

test("period and view live in the URL", async ({ page }) => {
  await openMap(page);
  await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "Next 16 days" }).click();
  await expect(page).toHaveURL(/[?&]days=16(&|$)/, NAV);
  await expect(page.getByRole("heading", { level: 1, name: "Rain expected in the next 16 days, by county" })).toBeVisible(NAV);

  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Table" }).click();
  await expect(page).toHaveURL(/[?&]days=16&view=table(&|$)/, NAV);
  const table = page.getByRole("table", { name: "Rain expected in the next 16 days, by county" });
  await expect(table.locator("tbody tr")).toHaveCount(47, NAV);
  await expect(table.getByRole("rowheader", { name: /Kiambu \(your county\)/ })).toBeVisible();

  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Grid" }).click();
  await expect(page.getByTestId("county-grid").getByRole("listitem")).toHaveCount(47, NAV);

  await page.reload();
  await expect(page.getByTestId("county-grid")).toBeVisible({ timeout: 60_000 });
});

for (const theme of ["light", "dark"] as const) {
  test(`map page passes axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto(URL_MAP);
    await expect(page.getByTestId("area-map").or(page.getByTestId("map-unavailable"))).toBeVisible({ timeout: 90_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`map-${theme}.png`), fullPage: true });
    await page.goto(`${URL_MAP}&view=grid`);
    await expect(page.getByTestId("county-grid").or(page.getByTestId("map-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
  });
}
