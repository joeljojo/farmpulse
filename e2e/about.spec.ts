// About (spec 2.2, 2.6): the data sources and the exact rules, with the numbers the advice engine uses.
import { expect, test } from "@playwright/test";
import { rulesConfig as r } from "../src/lib/advice/rules.config";
import { expectNoAxeViolations } from "./axe";

test("is linked from the home page and shows the rules with the engine's numbers", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How FarmPulse works" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { level: 1, name: "How FarmPulse works" })).toBeVisible();

  await expect(page.getByTestId("rule-spray")).toContainText(`Wind below ${r.spray.calmBelowKmh} km/h`);
  await expect(page.getByTestId("rule-spray")).toContainText(`no rain for the next ${r.spray.noRainHours} hours`);
  await expect(page.getByTestId("rule-plant")).toContainText(
    `A dry gap of ${r.plant.dryGapDays}–${r.plant.drySpellDays - 1} days`,
  );
  await expect(page.getByTestId("rule-irrigate")).toContainText(`${r.irrigate.usefulRainFactor * 100}% of the rain`);
  await expect(page.getByTestId("rule-warnings")).toContainText(`gusts of ${r.warnings.strongWind.gustKmh} km/h`);
  // Each job shows all three verdicts as words, not colour alone.
  for (const status of ["Good", "Caution", "Avoid"]) {
    await expect(page.getByTestId("rule-harvest").getByText(status, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("table", { name: "Crop water factors (Kc)" })).toBeVisible();
  const data = page.getByRole("region", { name: "Where the data comes from" });
  await expect(data).toContainText("Open-Meteo (open-meteo.com), CC BY 4.0");
  await expect(data).toContainText("CC BY-IGO 3.0");
});

test("is linked from every area page", async ({ page }) => {
  await page.goto("/forecast/kiambu/gatundu-north?lat=-0.9&lon=36.8");
  await expect(page.getByRole("main").getByRole("link", { name: "How FarmPulse works" })).toBeVisible({ timeout: 60_000 });
});

for (const theme of ["light", "dark"] as const) {
  test(`passes axe (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
