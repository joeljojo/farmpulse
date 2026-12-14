import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const THEMES = ["light", "dark"] as const;

for (const theme of THEMES) {
  test.describe(`kitchen sink — ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    });

    test("renders every building block and passes axe", async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      page.on("pageerror", (err) => errors.push(err.message));

      await page.goto("/dev/kitchen-sink");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1, name: "Kitchen sink" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Use my location" })).toBeVisible();
      for (const status of ["Good", "Caution", "Avoid"]) {
        await expect(page.getByText(status, { exact: true }).first()).toBeVisible();
      }
      // Recharts renders client-side: wait for the bars.
      await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();

      // Table view is reachable and readable.
      await page.getByText("Table view").first().click();
      await expect(page.getByRole("table").first()).toBeVisible();

      await page.screenshot({ path: testInfo.outputPath(`kitchen-sink-${theme}.png`), fullPage: true });

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        targets: v.nodes.map((n) => n.target.join(" ")),
      }));
      expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
      expect(errors).toEqual([]);
    });

    test("theme toggle switches and remembers the theme", async ({ page }) => {
      await page.goto("/dev/kitchen-sink");
      const other = theme === "light" ? "dark" : "light";
      await page.getByRole("button", { name: `Switch to ${other} theme` }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", other);
      expect(await page.evaluate(() => localStorage.getItem("fp-theme"))).toBe(other);
    });
  });
}
