import { test, expect, type Page } from "@playwright/test";

// The market pages, their switcher, the region suggestion and the currency converter.
// Prices are stubbed, so nothing here depends on live data.

const QUOTED = "2026-12-24T12:00:00Z";
const PER_DOLLAR = { USD: 1, INR: 90, GBP: 0.75, AED: 3.6725 };
const change = { day: 1, week: 1, month: 1, quarter: 1, year: 1 };

const row = (symbol: string, name: string, last: number, currency: string, kind = "price") => ({
  symbol, name, kind, unit: null, last, currency, as_of: "2026-12-24", ...change,
  high52: last * 1.2, low52: last * 0.8, spark: [1, 2, 3], history: true, inr: { ...change, day: 2 },
});

const board = (slug: string) => ({
  success: true, slug, generated_at: QUOTED, quoted_at: QUOTED, curve: null, failed: [],
  currency: { code: "GBP", inr: 120, as_of: "2026-12-24", year: 3 },
  rows: slug === "uk" ? [row("^FTSE", "FTSE 100", 10938, "GBP", "index"), row("AZN.L", "AstraZeneca", 7500, "GBp")] : [row("EMAAR.AE", "Emaar Properties", 14.46, "AED")],
});

const rates = {
  success: true, generated_at: QUOTED,
  rates: Object.fromEntries(Object.entries(PER_DOLLAR).map(([code, per_usd]) => [code, { per_usd, previous: per_usd, at: QUOTED }])),
};

async function stubMarkets(page: Page, working = true): Promise<void> {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("**/functions/v1/fetch-market", (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers });
    const body = route.request().postDataJSON() as { market?: string; rates?: boolean };
    if (!working || (!body.rates && !body.market)) return route.fulfill({ status: 502, headers, json: { success: false } });
    return route.fulfill({ status: 200, headers, json: body.rates ? rates : board(body.market!) });
  });
  // The nightly figures have a spec of their own; the live table would put every company here twice.
  await page.route("**/rest/v1/world_instruments*", (route) => route.fulfill({ status: 200, headers, json: [] }));
}

const cookies = (page: Page) => page.getByRole("button", { name: "Essential Only" }).click();

test.describe("a reader in Dubai", () => {
  test.use({ timezoneId: "Asia/Dubai" });

  test("is offered the UAE page, and is not asked again after switching", async ({ page }) => {
    await stubMarkets(page);
    await page.goto("/global-markets/uk");
    await cookies(page);
    await expect(page.getByText("It looks like you're in the United Arab Emirates.")).toBeVisible();
    // A suggestion only: the page never moves by itself.
    await expect(page).toHaveURL(/\/global-markets\/uk$/);
    await page.getByRole("link", { name: "Switch to UAE" }).click();
    await expect(page).toHaveURL(/\/global-markets\/uae$/);
    await expect(page.getByRole("heading", { level: 1, name: "UAE stock market today" })).toBeVisible();

    await page.getByRole("button", { name: "Europe", exact: true }).click();
    await page.getByRole("link", { name: "UK", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "UK stock market today" })).toBeVisible();
    await expect(page.getByText("It looks like")).toHaveCount(0);
  });

  test("can stay, and the answer is remembered", async ({ page }) => {
    await stubMarkets(page);
    await page.goto("/global-markets/uk");
    await cookies(page);
    await page.getByRole("button", { name: "Stay here" }).click();
    await expect(page.getByText("It looks like")).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Choose a region, then a market.")).toBeVisible();
    await expect(page).toHaveURL(/\/global-markets\/uk$/);
  });
});

test.describe("a reader in India", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("is offered Market Pulse, and is offered nothing there", async ({ page }) => {
    await stubMarkets(page);
    await page.goto("/global-markets/uk");
    await cookies(page);
    await page.getByRole("link", { name: "Switch to India" }).click();
    await expect(page).toHaveURL(/\/market-pulse$/);
    await expect(page.getByRole("link", { name: "India", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("It looks like")).toHaveCount(0);
  });

  test("sees foreign prices in rupees and converts an amount", async ({ page }) => {
    await stubMarkets(page);
    await page.goto("/global-markets/uk");
    await cookies(page);
    const share = page.getByRole("row", { name: /AstraZeneca/ });
    await expect(share).toContainText("£75.00"); // sent as 7,500 pence
    await page.getByLabel("Show prices in").selectOption("INR");
    await expect(share).toContainText("₹9,000.00");
    await expect(share).toContainText("+2.00%");

    const converter = page.locator("section", { hasText: "Convert GBP to rupees" }).last();
    await expect(converter).toContainText("₹120.00");
    await converter.getByLabel("Amount").fill("2,500");
    await expect(converter).toContainText("₹3,00,000");
    await converter.getByLabel("Amount").fill("ten");
    await expect(converter).toContainText("Enter an amount in numbers");
  });

  test("is told when prices cannot be loaded, and can still switch", async ({ page }) => {
    await stubMarkets(page, false);
    await page.goto("/global-markets/uk");
    await cookies(page);
    await expect(page.getByText("Prices for this market could not be loaded.", { exact: false })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Germany", exact: true })).toBeVisible();
  });
});

test("an unknown market is a page not found", async ({ page }) => {
  await stubMarkets(page);
  await page.goto("/global-markets/atlantis");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No page at this address");
});
