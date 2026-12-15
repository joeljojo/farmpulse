// FP-1.3 "Done when": typing "Gatu" lists Gatundu North first; works with arrows + Enter.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("place search", () => {
  test('"Gatu" lists Gatundu North first and Enter opens it', async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox", { name: "Search for your area" });
    await box.pressSequentially("Gatu", { delay: 50 });

    const options = page.getByRole("option");
    await expect(options.first()).toContainText("Gatundu North");
    await expect(options.first()).toContainText("Kiambu County");
    await expect(options.nth(1)).toContainText("Gatundu South");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");

    // Arrows move the selection and wrap around.
    await box.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await box.press("ArrowUp");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await box.press("ArrowUp");
    await expect(options.last()).toHaveAttribute("aria-selected", "true");
    await box.press("ArrowDown");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");

    await box.press("Enter");
    await expect(page).toHaveURL(/\/advice\/kiambu\/gatundu-north\?lat=-0\.9&lon=36\.8$/);
  });

  test("Escape closes the list; a nonsense query says so", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox", { name: "Search for your area" });
    await box.pressSequentially("Kitui", { delay: 30 });
    await expect(page.getByRole("option").first()).toContainText("Kitui");
    await box.press("Escape");
    await expect(box).toHaveAttribute("aria-expanded", "false");

    await box.fill("qxzq");
    await expect(page.getByRole("status")).toContainText("No places in Kenya match");
  });

  test("passes axe with the list open", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Search for your area" }).pressSequentially("Gatu", { delay: 30 });
    await expect(page.getByRole("option").first()).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
