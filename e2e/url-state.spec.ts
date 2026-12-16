// FP-1.5 "Done when": reloading or sharing the URL restores the same area; last area remembered in localStorage.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const URL_GN = "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8";

async function expectGatunduNorth(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Farm advice for Gatundu North" })).toBeVisible();
  await expect(page.getByTestId("area-subtitle")).toHaveText("Kiambu County · around −0.90, 36.80");
  await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8$/);
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target.join(" ")) }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
}

test("search → area URL; reload and a fresh visitor see the same area", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search for your area" }).pressSequentially("Gatu", { delay: 40 });
  await expect(page.getByRole("option").first()).toContainText("Gatundu North");
  await page.keyboard.press("Enter");
  await expectGatunduNorth(page);

  await page.reload();
  await expectGatunduNorth(page);

  // Sharing: someone else opens the link with no history at all.
  const other = await browser.newContext();
  const shared = await other.newPage();
  await shared.goto(page.url());
  await expectGatunduNorth(shared);
  await other.close();
});

test("the last area is remembered on the home page and can be forgotten", async ({ page }) => {
  await page.goto(URL_GN);
  await expectGatunduNorth(page);
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("fp-last-area") ?? "null")))
    .toEqual({ county: "Kiambu", countySlug: "kiambu", subcounty: "Gatundu North", subcountySlug: "gatundu-north", lat: -0.9, lon: 36.8 });

  await page.goto("/");
  const resume = page.getByRole("link", { name: /Continue with Gatundu North, Kiambu County/ });
  await expect(resume).toBeVisible();
  await resume.click();
  await expectGatunduNorth(page);

  await page.goto("/");
  await page.getByRole("button", { name: "Forget this area" }).click();
  await expect(resume).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("fp-last-area"))).toBeNull();
});

test("imprecise or missing coordinates become the canonical URL", async ({ page }) => {
  await page.goto("/advice/kiambu/gatundu-north?lat=-0.93&lon=36.81");
  await expectGatunduNorth(page);
  await page.goto("/advice/kiambu/gatundu-north");
  await expectGatunduNorth(page);
});

test("an unknown area says so and is not indexed", async ({ page }) => {
  // Advice pages are partially prerendered: for a path not built ahead, the shell starts streaming before the
  // area is checked, so the first answer can be 200 with noindex rather than 404 (Next.js streaming contract).
  const res = await page.goto(`/advice/kiambu/atlantis-${Date.now()}?lat=-0.9&lon=36.8`);
  expect([200, 404]).toContain(res?.status());
  await expect(page.getByRole("heading", { level: 1, name: "We could not find that area" })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  await page.getByRole("link", { name: "Choose your area" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("popular areas open their sub-county", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Popular areas" }).getByRole("link", { name: "Kitale" }).click();
  await expect(page).toHaveURL(/\/advice\/trans-nzoia\/saboti\?lat=1\.0&lon=35\.0$/);
  await expect(page.getByRole("heading", { level: 1, name: "Farm advice for Saboti" })).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`home and advice pages pass axe (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`home-${theme}.png`), fullPage: true });

    await page.goto(URL_GN);
    await expectGatunduNorth(page);
    // Check the whole page: the advice, or the card that says the weather is unavailable.
    await expect(page.getByTestId("advice").or(page.getByTestId("weather-unavailable"))).toBeVisible({ timeout: 60_000 });
    await expectNoAxeViolations(page);
    await page.screenshot({ path: testInfo.outputPath(`advice-${theme}.png`), fullPage: true });
  });
}
