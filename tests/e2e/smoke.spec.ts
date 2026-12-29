import { expect, test } from "@playwright/test";

test.describe("PriceTracked browser smoke", () => {
  test("home page renders the hero, tracker form and navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: /Track prices/i })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "How it works" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Watchlist" })).toHaveAttribute("href", "/watchlist");
    await expect(nav.getByRole("link", { name: "Alerts" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Settings" })).toBeVisible();

    const main = page.locator("main.home-shell");
    await expect(main.getByLabel("Product URL")).toBeVisible();
    await expect(main.getByRole("button", { name: "Track price" })).toBeVisible();
  });

  test("skip link is the first keyboard stop and jumps to main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
  });

  test("theme switch toggles the document theme and persists", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /Track prices/i })).toBeVisible();
    const html = page.locator("html");
    const themeSwitch = page.locator("header .theme-switch").first();

    await expect(html).toHaveAttribute("data-theme-pref", "system");
    await themeSwitch.click();
    await expect(html).toHaveAttribute("data-theme-pref", "light");
    await expect(html).toHaveAttribute("data-theme", "light");

    await themeSwitch.click();
    await expect(html).toHaveAttribute("data-theme-pref", "dark");
    await expect(html).toHaveAttribute("data-theme", "dark");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
  });

  test("nav link reaches the how-it-works page", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(page.getByRole("heading", { level: 1, name: "How it works" })).toBeVisible();
  });

  test("header quick-add sheet opens and closes with Escape", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /Track prices/i })).toBeVisible();
    const trigger = page.getByRole("button", { name: "Quick add" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Paste a product link" })).toBeVisible();
    await expect(dialog.getByLabel("Product URL")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("standalone alerts and settings pages render", async ({ page }) => {
    await page.goto("/alerts");
    await expect(page.getByRole("heading", { level: 1, name: "Alerts" })).toBeVisible();
    await expect(page.getByText(/Sign in to see your alerts/i)).toBeVisible();

    await page.goto("/settings");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Appearance" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Account" })).toBeVisible();
  });

  test("settings appearance controls update theme and glass and persist", async ({ page }) => {
    await page.goto("/settings");
    const html = page.locator("html");

    await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: /Dark/ }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");

    await page.getByRole("radiogroup", { name: "Glass intensity" }).getByRole("radio", { name: /Solid/ }).click();
    await expect(html).toHaveAttribute("data-glass", "solid");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(html).toHaveAttribute("data-glass", "solid");
  });

  test("mobile tab bar hides Add on Home, shows it elsewhere and navigates", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const tabbar = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(tabbar).toBeVisible();
    await expect(tabbar.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(tabbar.getByRole("link", { name: "Watchlist" })).toBeVisible();
    await expect(tabbar.getByRole("button", { name: "Add a product" })).toHaveCount(0);

    await tabbar.getByRole("link", { name: "Watchlist" }).click();
    await expect(page).toHaveURL(/\/watchlist$/);
    await expect(tabbar.getByRole("button", { name: "Add a product" })).toBeVisible();

    await tabbar.getByRole("link", { name: "Alerts" }).click();
    await expect(page).toHaveURL(/\/alerts$/);
    await expect(page.getByRole("heading", { level: 1, name: "Alerts" })).toBeVisible();
  });

  test("watchlist has a dedicated route", async ({ page }) => {
    await page.goto("/watchlist");
    await expect(page).toHaveURL(/\/watchlist$/);
    const main = page.locator("main");
    await expect(main).toBeVisible();
  });

  test("legal pages render", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: /Privacy/i })).toBeVisible();

    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: /Terms/i })).toBeVisible();
  });

  test("offline fallback page renders", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("share page with an unknown token shows the 404 page", async ({ page }) => {
    const response = await page.goto("/share/bad-token");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This trail went cold." })).toBeVisible();
  });

  test("invalid product id returns a real 404 page", async ({ page }) => {
    const response = await page.goto("/products/not-an-id");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This trail went cold." })).toBeVisible();
  });

  test("unknown route returns a real 404 page", async ({ page }) => {
    const response = await page.goto("/definitely-not-a-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Error 404 · lost trail")).toBeVisible();
  });
});
