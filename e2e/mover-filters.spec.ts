import { test, expect, type Page, type Route } from "@playwright/test";

// The filters on the gainers, losers and delivery lists. Every read is stubbed.

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,HEAD,OPTIONS" };
const stamp = new Date().toISOString();
const quote = (symbol: string, changePct: number, cap: number) => ({
  symbol, name: `${symbol} Limited`, sector: "Auto", price: 100, change: 1, change_pct: changePct, market_cap: cap, pe: 20, high_52: 120, low_52: 80,
  volume: 5_000_000, day_high: 101, day_low: 99, open_price: 100, prev_close: 99, updated_at: stamp,
});
const mover = (symbol: string, name: string | null, change_pct: number) => ({ symbol, name, price: 100, change_pct, value_cr: 5, volume: 1000, volume_vs_week: 4 });

// 100 large companies, so FUTCO (the 101st) is mid cap.
const QUOTES = [...Array.from({ length: 100 }, (_, i) => quote(`BIG${i}`, 0.1, 10_000 - i)), quote("FUTCO", 3, 500), quote("CASHCO", 7, 400)];
const SNAPSHOTS: Record<string, unknown[]> = {
  gainers: [mover("TINYCO", null, 20)],
  volume_gainers: [mover("TINYCO", null, 9), mover("GOLDETF", "Some Gold ETF", 1)],
};
const TABLES: Record<string, unknown[]> = {
  screener_stocks: QUOTES,
  fo_lot_sizes: [{ symbol: "FUTCO" }, { symbol: "BIG1" }],
  nse_securities: [{ symbol: "TINYCO", name: "Tiny Company Limited" }],
  nse_etfs: [{ symbol: "GOLDETF" }],
  stock_period_returns: [["BIG1", 4], ["CASHCO", 42.5], ["FUTCO", -9], ["UNLISTED", 300]].map(([symbol, pct]) => ({ symbol, pct, trade_date: "2027-01-01", close: 100 })),
  index_constituents: [{ index_name: "NIFTY BANK", symbol: "CASHCO", company: "CASHCO Limited", industry: "Banks" }],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await page.route("**/data/screener-universe*", (route: Route) => route.fulfill({ status: 404, body: "" }));
  await page.route("**/rest/v1/**", (route: Route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
    const url = new URL(route.request().url());
    const name = url.pathname.split("/").pop()!;
    const kind = Object.keys(SNAPSHOTS).find((k) => url.searchParams.get("kind") === `in.(${k})`);
    const json = name === "market_snapshots" ? (kind ? [{ kind, as_of: stamp, payload: SNAPSHOTS[kind] }] : []) : TABLES[name] ?? [];
    return route.fulfill({ status: 200, headers: HEADERS, json });
  });
  await page.route("**/functions/v1/**", (route: Route) => route.fulfill({ status: 200, headers: HEADERS, json: {} }));
});

const list = (page: Page) => page.getByRole("table", { name: /on NSE today/ });

test("names and links a company NSE lists without a name, and leaves funds out", async ({ page }) => {
  await page.goto("/markets/volume-shockers");
  await expect(list(page)).toContainText("Tiny Company Limited");
  await expect(list(page).getByRole("link", { name: "TINYCO" })).toHaveAttribute("href", "/stock/TINYCO");
  await expect(list(page)).not.toContainText("GOLDETF");
});

test("filters by segment and size, keeps them in the address and on the next list", async ({ page }) => {
  await page.goto("/markets/top-gainers");
  await expect(list(page)).toContainText("TINYCO");

  await page.getByRole("button", { name: "F&O", exact: true }).click();
  await expect(list(page).getByRole("link")).toHaveText(["FUTCO", "BIG1"]);
  await page.getByRole("button", { name: "Mid", exact: true }).click();
  await expect(list(page).getByRole("link")).toHaveText(["FUTCO"]);
  await expect(page).toHaveURL(/\?segment=fno&size=mid$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/markets\/top-gainers$/);
  await expect(page.getByRole("link", { name: "Top losers", exact: true }).first()).toHaveAttribute("href", /segment=fno&size=mid/);

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(list(page)).toContainText("TINYCO");
});

test("a shared link opens with its filters, and an empty result says so", async ({ page }) => {
  await page.goto("/markets/top-gainers?segment=cash&index=nifty-bank");
  await expect(list(page).getByRole("link")).toHaveText(["CASHCO"]);
  await page.getByRole("button", { name: "F&O", exact: true }).click();
  await expect(page.getByText("No stock on this list matches the filters.")).toBeVisible();
});

test("ranks over a longer period, from the stored changes", async ({ page }) => {
  await page.goto("/markets/top-gainers");
  await page.getByRole("button", { name: "1 month", exact: true }).click();
  await expect(page).toHaveURL(/\?period=1m$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Top gainers on NSE over a month");
  const month = page.getByRole("table", { name: "Top gainers on NSE over a month" });
  await expect(month.getByRole("link")).toHaveText(["CASHCO", "BIG1"]);
  await expect(month).toContainText("+42.50%");

  await page.getByRole("link", { name: "Top losers", exact: true }).first().click();
  await expect(page.getByRole("table", { name: "Top losers on NSE over a month" }).getByRole("link")).toHaveText(["FUTCO"]);

  // A list with no longer periods keeps its own rows and offers none.
  await page.getByRole("link", { name: "Volume shockers", exact: true }).first().click();
  await expect(list(page)).toContainText("Tiny Company Limited");
  await expect(page.getByRole("button", { name: "1 month", exact: true })).toHaveCount(0);
});
