// FP-6.1 "Done when": installable, and the last area opens offline (UAT-FP-16: readable, with a "saved at" time).
// The service worker only runs in a production build, so the offline tests need `npm run start` (CI, or a server given
// with E2E_BASE_URL); against the dev server they are skipped. Chromium only (CDP and Cache Storage checks).
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

const URL_GN = "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const URL_FORECAST = "/forecast/kiambu/gatundu-north?lat=-0.9&lon=36.8";
const NEVER_OPENED = "/season/nakuru/molo?lat=-0.2&lon=35.7";
const PRODUCTION = !!process.env.CI || !!process.env.E2E_BASE_URL;

test("the web app manifest names the app and has installable icons", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "FarmPulse", start_url: "/", display: "standalone" });
  const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
  for (const icon of manifest.icons) {
    const png = await request.get(icon.src);
    expect(png.ok(), icon.src).toBe(true);
    expect(png.headers()["content-type"]).toBe("image/png");
  }
});

test.describe("offline (production build)", () => {
  test.skip(!PRODUCTION, "The service worker is only registered in a production build.");

  async function serviceWorkerReady(page: Page) {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    // clientsClaim: the page is controlled once the worker activates.
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  }

  async function saved(page: Page, url: string) {
    await expect
      .poll(() => page.evaluate((u) => caches.match(new URL(u, location.origin).href).then((r) => !!r), url), {
        timeout: 30_000,
      })
      .toBe(true);
  }

  test("Chrome finds the app installable", async ({ page }) => {
    await serviceWorkerReady(page);
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
  });

  test("the last area opens offline with the time it was saved", async ({ page, context }) => {
    await serviceWorkerReady(page);
    await page.goto(URL_GN);
    await expect(page.getByTestId("advice")).toBeVisible({ timeout: 60_000 });
    // An in-app navigation is saved too (SerwistProvider asks the worker to fetch the page).
    await page.locator('a[href^="/forecast/kiambu/gatundu-north"]:visible').first().click();
    await expect(page).toHaveURL(/\/forecast\/kiambu\/gatundu-north/);
    await saved(page, URL_GN);
    await saved(page, URL_FORECAST);

    await context.setOffline(true);

    // Reopen the area directly: the advice itself (streamed into the saved page), not just the frame.
    await page.goto(URL_GN);
    await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();
    const notice = page.getByTestId("offline-notice");
    await expect(notice).toContainText(/You are offline\. This page was saved \d{1,2} \w{3}, \d{2}:\d{2}\./);
    await expectNoAxeViolations(page);

    await page.goto(URL_FORECAST);
    await expect(page.getByRole("heading", { level: 1, name: "16-day forecast" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Temperature, next 48 hours" })).toBeVisible();
    await expect(notice).toBeVisible();

    // …and from the "Continue with" link on the home page (precached).
    await page.goto("/");
    await page.getByRole("link", { name: /Continue with Gatundu North/ }).click();
    await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north/);
    await expect(page.getByRole("heading", { name: "Farm jobs this week · maize" })).toBeVisible();

    // A page never opened on this device shows the offline page, which still offers the last area.
    await page.goto(NEVER_OPENED);
    await expect(page.getByRole("heading", { level: 1, name: "You are offline" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Continue with Gatundu North/ })).toBeVisible();
    await expectNoAxeViolations(page);

    await context.setOffline(false);
    await expect(notice).toBeHidden();
  });
});
