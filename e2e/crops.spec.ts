// FP-4.4: which crops suit this week, with water need vs useful rain; the numbers match the advice page's Irrigate card.
import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_CROPS = "/crops/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const NAV = { timeout: 45_000 };

test("lists five crops with a status, a reason and the water numbers", async ({ page }) => {
  await page.goto(URL_CROPS);
  await expect(page.getByTestId("crops")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Which crops suit this week?" })).toBeVisible();
  const table = page.getByRole("table", { name: "Crops this week: status, reason and water" });
  await expect(table.getByRole("rowheader")).toHaveText(["Maize", "Beans", "Tomatoes", "Kale", "Potatoes"]);
  for (const row of await table.locator("tbody tr").all()) {
    await expect(row).toHaveAttribute("data-status", /^(good|caution|avoid)$/);
  }
  await expect(page.getByTestId("crops-caption")).toContainText("Rain covers the water need");
  await page.getByText("Table view", { exact: true }).click();
  await expect(page.getByRole("table", { name: "Water: crop needs vs useful rain (7 days)" }).locator("tbody tr")).toHaveCount(5);
});

test("maize matches the advice page's Irrigate card, and the stage is in the URL", async ({ page }) => {
  await page.goto("/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&stage=flowering");
  await expect(page.getByTestId("advice")).toBeVisible({ timeout: 60_000 });
  const irrigate = (await page.getByTestId("job-irrigate").innerText()).replace(/\s+/g, " ");

  await page.goto(`${URL_CROPS}&stage=flowering`);
  await expect(page.getByTestId("crops")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByLabel("Stage:")).toHaveValue("flowering");
  const reason = (await page.getByTestId("reason-maize").innerText()).replace(/\s+/g, " ");
  // The water sentence (after any warning) is the advice card's reason.
  const water = reason.slice(reason.search(/(Not needed|Top up|Irrigate)/));
  expect(irrigate).toContain(water);

  await page.getByLabel("Stage:").selectOption("harvest");
  await expect(page).toHaveURL(/[?&]stage=harvest(&|$)/, NAV);
});

for (const theme of ["light", "dark"] as const) {
  test(`crops page passes axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto(URL_CROPS);
    await expect(page.getByTestId("crops").or(page.getByTestId("weather-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`crops-${theme}.png`), fullPage: true });
  });
}
