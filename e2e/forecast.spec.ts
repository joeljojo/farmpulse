// FP-4.1 "Done when": the forecast page as in the mockup, and its table can be read with a keyboard. Also the area tabs
// shared by every area page.
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_FC = "/forecast/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const NAV = { timeout: 45_000 };

async function openForecast(page: Page, url = URL_FC) {
  await page.goto(url);
  await expect(page.getByTestId("forecast")).toBeVisible({ timeout: 60_000 });
}

test("shows 16 days with a good-for note, today first and marked", async ({ page }, testInfo) => {
  await openForecast(page);
  await expect(page.getByRole("heading", { level: 1, name: "16-day forecast" })).toBeVisible();
  await expect(page.getByTestId("area-subtitle")).toHaveText("Gatundu North · Kiambu County");

  const table = page.getByRole("table", { name: "Weather for each of the next 16 days" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(16);
  await expect(rows.first()).toHaveAttribute("aria-current", "date");
  await expect(rows.first().getByRole("rowheader")).toContainText("(today)");
  for (const label of await rows.locator("td:last-child").allInnerTexts()) {
    expect(label.trim()).toMatch(/^(Stay off fields|Planting if moist|Spraying · drying|Drying|No data)$/);
  }
  // Wind is left out on phones (mockup).
  const columns = ["Day", "Weather", "High / low", "Rain", "Chance", "Wind", "Good for"];
  await expect(table.getByRole("columnheader").filter({ visible: true })).toHaveText(
    testInfo.project.name === "mobile" ? columns.filter((c) => c !== "Wind") : columns,
  );
});

test("the 48-hour charts have captions and table views", async ({ page }) => {
  await openForecast(page);
  await expect(page.getByRole("heading", { name: "Temperature, next 48 hours" })).toBeVisible();
  await expect(page.getByTestId("temp48-caption")).toContainText(/Warmest about \d+°C/);
  await expect(page.getByRole("heading", { name: "Rain, next 48 hours" })).toBeVisible();
  await expect(page.getByTestId("rain48-caption")).toContainText(/48 hours/);

  const views = page.getByText("Table view", { exact: true });
  await expect(views).toHaveCount(2);
  await views.nth(0).click();
  await expect(page.getByRole("table", { name: "Temperature, next 48 hours" }).locator("tbody tr")).toHaveCount(48);
  await views.nth(1).click();
  await expect(page.getByRole("table", { name: "Rain, next 48 hours" }).locator("tbody tr")).toHaveCount(24);
});

test("the table view opens from the keyboard", async ({ page }) => {
  await openForecast(page);
  const summary = page.locator("summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table", { name: "Temperature, next 48 hours" })).toBeVisible();
});

test("the tabs keep the area and the crop", async ({ page }, testInfo) => {
  await openForecast(page, `${URL_FC}&crop=beans`);
  const nav = page.getByRole("navigation", { name: "Area pages" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: /Forecast/ })).toHaveAttribute("aria-current", "page");
  // By keyboard: in dev mode Next's indicator sits over the bottom bar's first link.
  await nav.getByRole("link", { name: "Advice" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8&crop=beans$/, NAV);
  await expect(page.getByRole("heading", { name: "Farm jobs this week · beans" })).toBeVisible(NAV);
  // Phones get the bottom bar, wide screens the tab bar.
  const mobile = testInfo.project.name === "mobile";
  // (After a client navigation Next keeps the previous page hidden, so look only at what is shown.)
  const shown = page.getByRole("navigation", { name: "Area pages" }).filter({ visible: true });
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveClass(mobile ? /fixed/ : /overflow-x-auto/);
});

test("odd coordinates redirect on the same tab", async ({ page }) => {
  await page.goto("/forecast/kiambu/gatundu-north?lat=-0.97&lon=36.9");
  await expect(page).toHaveURL(/\/forecast\/kiambu\/gatundu-north\?lat=-1\.0&lon=36\.9$/, NAV);
});

for (const theme of ["light", "dark"] as const) {
  test(`forecast page passes axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto(URL_FC);
    await expect(page.getByTestId("forecast").or(page.getByTestId("weather-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`forecast-${theme}.png`), fullPage: true });
  });
}
