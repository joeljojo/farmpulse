// FP-5.1: market prices. "Done when": the page renders for Gatundu with a Nairobi market (Kangemi, ADR 0011 §1).
import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_MARKET = "/market/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const NAV = { timeout: 45_000 };

test("Gatundu North's nearest market is in Nairobi, with four price cards and a comparison", async ({ page }) => {
  await page.goto(URL_MARKET);
  await expect(page.getByTestId("market")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Market prices" })).toBeVisible();
  await expect(page.getByTestId("area-subtitle")).toHaveText(/^Nearest market: .+\(Nairobi\) · \d+ km away$/);

  const cards = page.getByTestId("price-cards");
  for (const key of ["maize", "beans", "tomatoes", "potatoes"]) {
    await expect(cards.getByTestId(`price-${key}`)).toBeVisible();
  }
  await expect(cards.getByTestId("price-maize")).toContainText(/KES [\d,]+/);
  await expect(cards.getByTestId("price-maize").getByTestId("price-change")).toHaveText(
    /^(▲.*higher than|▼.*lower than|●About the same as|No earlier price)/,
  );

  const comparison = page.getByTestId("comparison");
  await expect(comparison.getByRole("heading", { name: /^Maize price at \d+ markets$/ })).toBeVisible();
  await expect(page.getByTestId("compare-caption")).toContainText("Maize is cheapest in");
  await comparison.getByText("Table view", { exact: true }).click();
  await expect(comparison.getByRole("table").getByRole("cell", { name: /\(your market\)$/ })).toBeVisible();
});

test("phones reach Area map and Crops from the foot of the page", async ({ page }, testInfo) => {
  await page.goto(URL_MARKET);
  await expect(page.getByTestId("market")).toBeVisible({ timeout: 60_000 });
  const more = page.getByRole("navigation", { name: "More pages for this area" });
  if (testInfo.project.name !== "mobile") {
    await expect(more).toBeHidden();
    return;
  }
  await expect(more.getByRole("link")).toHaveText(["Area map", "Crops"]);
  await expect(more.getByRole("link", { name: "Crops" })).toHaveAttribute("href", /^\/crops\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8/);
  await expect(page.getByRole("navigation", { name: "Area pages" }).filter({ visible: true }).getByRole("link")).toHaveText([
    "Advice",
    "Forecast",
    "Season",
    "Market",
    "Ask",
  ]);
});

test("another market can be chosen, and the choice is in the URL", async ({ page }) => {
  await page.goto(URL_MARKET);
  await expect(page.getByTestId("market")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("market-select").locator("summary").click();
  await page.getByRole("navigation", { name: "Choose a market" }).getByRole("link", { name: /Kisumu/ }).click();
  await expect(page).toHaveURL(/[?&]market=\d+(&|$)/, NAV);
  await expect(page.getByTestId("area-subtitle").filter({ visible: true })).toHaveText(/^Market: Kibuye \(Kisumu\) · \d+ km away$/, NAV);
});

for (const theme of ["light", "dark"] as const) {
  test(`market page passes axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto(URL_MARKET);
    await expect(page.getByTestId("market").or(page.getByTestId("market-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`market-${theme}.png`), fullPage: true });
  });
}
