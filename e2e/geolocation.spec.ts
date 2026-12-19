// FP-1.4 "Done when": Playwright with mocked geolocation lands on the right area.
import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

test.describe("use my location", () => {
  test.describe("permission granted", () => {
    // A farm near Kamwangi in Gatundu North; the exact position must never reach the server.
    test.use({ geolocation: { latitude: -0.9312, longitude: 36.8167 }, permissions: ["geolocation"] });

    test("lands on Gatundu North and sends only rounded coordinates", async ({ page }) => {
      const sent: string[] = [];
      page.on("request", (req) => {
        if (new URL(req.url()).origin === new URL(page.url() || req.url()).origin) sent.push(req.url());
      });

      await page.goto("/");
      await expect(page.getByText("rounded to about 10 km on this device")).toBeVisible();
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8$/);

      const locateCall = sent.find((u) => u.includes("/api/locate"));
      expect(locateCall).toBeDefined();
      const params = new URL(locateCall!).searchParams;
      expect(params.get("lat")).toBe("-0.9");
      expect(params.get("lon")).toBe("36.8");
      expect(sent.join(" ")).not.toMatch(/-0\.93|36\.81/);
    });
  });

  test.describe("outside Kenya", () => {
    test.use({ geolocation: { latitude: 51.5072, longitude: -0.1276 }, permissions: ["geolocation"] });

    test("explains that FarmPulse covers Kenya only", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "outside Kenya" })).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
      await expectNoAxeViolations(page);
    });
  });

  test.describe("permission denied", () => {
    test.use({ permissions: [] });

    test("says so plainly and keeps search available", async ({ page, context }) => {
      await context.clearPermissions();
      // Headless Chromium has no prompt to click: make the denial explicit and deterministic.
      await page.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (_ok, fail) =>
          fail?.({ code: 1, message: "User denied Geolocation", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
      });
      await page.goto("/");
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Location is turned off for this site" })).toBeVisible();
      // UAT-FP-02: the search box is focused, ready to type.
      await expect(page.getByRole("combobox", { name: "Search for your area" })).toBeFocused();
      await expect(page.getByRole("button", { name: "Use my location" })).toBeEnabled();
      await expectNoAxeViolations(page);
    });
  });
});
