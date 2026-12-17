import { expect, test } from "@playwright/test";

test.describe("PriceTracked browser smoke", () => {
  test("home page renders the hero, tracker form and navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: /Track prices/i })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "How it works" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Watchlist" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Alerts" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Settings" })).toBeVisible();

    await expect(page.getByLabel("Product URL")).toBeVisible();
    await expect(page.getByRole("button", { name: "Track price" })).toBeVisible();
  });

  test("theme switch toggles the document theme and persists", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const before = await html.getAttribute("data-theme");

    await page.locator(".theme-switch").click();
    const after = await html.getAttribute("data-theme");
    expect(after).not.toBe(before);
    expect(["light", "dark"]).toContain(after);

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", after!);
  });

  test("nav link reaches the how-it-works page", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(page.getByRole("heading", { level: 1, name: "How it works" })).toBeVisible();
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

  test("legal pages render", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: /Privacy/i })).toBeVisible();

    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: /Terms/i })).toBeVisible();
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
