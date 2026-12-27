import { test, expect, type Page, type Route } from "@playwright/test";
import { stubWorldStocks } from "./world-stub";

// The pages behind the market tables: one company, one coin, and every market side by side.
// Prices and stored figures are stubbed, so nothing here depends on live data.

const QUOTED = "2026-12-24T21:00:00Z";
const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const change = { day: 1, week: 1, month: 1, quarter: 1, year: 1 };
const price = (symbol: string, name: string, last: number) => ({
  symbol, name, kind: "price", unit: null, last, currency: "USD", as_of: "2026-12-24", ...change,
  high52: last * 1.25, low52: last * 0.5, spark: [1, 2, 3], history: true, inr: { ...change, day: 2 },
});
const BOARD_ROWS: Record<string, ReturnType<typeof price>[]> = { us: [price("AAPL", "Apple", 200)], crypto: [price("BTC-USD", "Bitcoin", 80_000)] };

const returns = (y1: number) => ({ m1: 1, m3: 2, m6: 3, y1, y3: 8, y5: 10, y10: 12 });
const risk = {
  volatility: 25, worst_year: -20, best_day: ["2026-04-01", 6], worst_day: ["2026-03-01", -5],
  worst_decade: { pct: -35, peak: "2021-12", low: "2022-10" }, home: null, nifty: { symbol: "^NSEI", beta: 1.1, correlation: 0.4, months: 60 },
};
const stats = (row: ReturnType<typeof price>) => ({
  as_of: "2026-12-24", last: row.last, currency: "USD", returns: returns(20), inr: returns(27), years: [[2025, 10, 14], [2026, 20, 27]],
  growth: { from: "2016-12", inr: [100_000, 150_000, 300_000] }, risk, row, last_inr: row.last * 90,
});
const year = (end: string, revenue: number) => ({
  end, revenue, gross: revenue * 0.4, operating: revenue * 0.3, net: revenue * 0.25, assets: revenue, equity: revenue / 2, debt: revenue / 4,
  cash: null, current_assets: null, current_liabilities: null, operating_cash: revenue * 0.3, capex: null, free_cash: null, shares: null,
});
const facts = (cap: number) => ({ cap_usd: cap, cap_inr: cap * 90, pe: 30, pb: 15, eps: 8.98, year_end: "2025-12-31", margin: 25, roe: 50, debt_equity: 0.5, revenue_growth: 10, dividend_yield: 0.5, as_of: "2026-12-24" });
const stored = (symbol: string, name: string, over: object = {}) => ({ symbol, name, stats: stats(price(symbol, name, 100)), returns: returns(20), inr: returns(27), years: [[2025, 10, 14], [2026, 20, 27]], growth: null, risk, company: null, facts: null, extra: null, ...over });
const profile = {
  industry: "Consumer Electronics", city: "Cupertino", country: "United States", employees: 150_000, website: "https://www.apple.com", insiders: 0.1, institutions: 65, institution_count: 7000,
  holders: [], filings: [], insider_trades: [{ date: "2026-11-02", name: "Jane Example", role: "Director", kind: "sold", shares: 1000, value: 199_000 }],
};
const TABLE = [
  stored("^NSEI", "Nifty 50"), stored("^GSPC", "S&P 500"), stored("^FTSE", "FTSE 100", { returns: returns(-4), inr: returns(3) }),
  stored("AAPL", "Apple", {
    stats: stats(BOARD_ROWS.us[0]), facts: facts(3e12), profile,
    company: { currency: "USD", annual: [year("2024-12-31", 4e11), year("2025-12-31", 4.4e11)], quarterly: [year("2026-09-30", 1e11)], net_12m: 1.1e11,
      valuation: { as_of: "2026-12-24", currency: "USD", market_cap: 3e12, pe: 30, eps: 8.98, next_results: { date: "2099-01-29", estimated: true } }, dividends: [["2026-11-07", 0.26]], dividend_currency: "USD", splits: [["2020-08-31", "4-for-1"]] },
  }),
  stored("005930.KS", "Samsung Electronics", { facts: facts(5e11), profile: { ...profile, country: "South Korea" } }),
  stored("BTC-USD", "Bitcoin", { stats: stats(BOARD_ROWS.crypto[0]) }),
];

function answerTable(route: Route): Promise<void> {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
  const wanted = new URL(route.request().url()).searchParams.get("symbol") ?? "";
  const one = wanted.startsWith("eq.");
  const symbols = one ? [wanted.slice(3)] : wanted.slice(4, -1).split(",").map((s) => s.replaceAll('"', ""));
  const rows = TABLE.filter((r) => symbols.includes(r.symbol));
  const single = route.request().headers().accept?.includes("vnd.pgrst.object");
  return route.fulfill({ status: 200, headers: HEADERS, json: single ? rows[0] : rows });
}

function answerMarket(route: Route): Promise<void> {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
  const body = route.request().postDataJSON() as { market?: string; rates?: boolean };
  if (body.rates) return route.fulfill({ status: 200, headers: HEADERS, json: { success: true, generated_at: QUOTED, rates: { USD: { per_usd: 1, previous: 1, at: QUOTED }, INR: { per_usd: 90, previous: 90, at: QUOTED } } } });
  const rows = BOARD_ROWS[body.market ?? ""];
  return rows
    ? route.fulfill({ status: 200, headers: HEADERS, json: { success: true, slug: body.market, generated_at: QUOTED, quoted_at: QUOTED, rows, failed: [], currency: null, curve: null } })
    : route.fulfill({ status: 502, headers: HEADERS, json: { success: false } });
}

async function visit(page: Page, path: string): Promise<void> {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await page.route("**/functions/v1/fetch-market", answerMarket);
  await page.route("**/rest/v1/world_instruments*", answerTable);
  await stubWorldStocks(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Essential Only" }).click();
}
const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("a foreign company has its price in rupees, accounts, dividends and peers", async ({ page }) => {
  await visit(page, "/global-markets/us/apple");
  await expect(page.getByRole("heading", { level: 1, name: /^Apple/ })).toBeVisible();
  await expect(page.getByText("₹18,000.00", { exact: true })).toBeVisible();
  await expect(section(page, "Key figures")).toContainText("₹270.00 lakh crore");

  const accounts = section(page, "Accounts");
  await expect(accounts.getByRole("row", { name: /^Revenue growth/ })).toContainText("+10.0%");
  await accounts.getByRole("button", { name: "Quarterly" }).click();
  await expect(accounts.getByRole("row", { name: /^Revenue growth/ })).toHaveCount(0);
  await expect(accounts.getByRole("columnheader", { name: /^Sept? 2026$/ })).toBeVisible();

  await expect(section(page, "Dividends and splits")).toContainText("4-for-1");
  await expect(section(page, "Insiders' own dealing").getByRole("row", { name: /^Jane Example/ })).toContainText("$199,000");
  await section(page, "Similar companies").getByRole("link", { name: "Samsung Electronics" }).first().click();
  await expect(page).toHaveURL(/\/global-markets\/south-korea\/samsung-electronics$/);
  // Outside the US the source does not say which currency a dealing is in, so its worth is left out.
  const dealing = section(page, "Insiders' own dealing");
  await expect(dealing.getByRole("row", { name: /^Jane Example/ })).toContainText("1,000");
  await expect(dealing).not.toContainText("$");
});

test("a coin carries the risk notice and the tax rules, and offers no way to buy", async ({ page }) => {
  await visit(page, "/global-markets/crypto/bitcoin");
  await expect(page.getByText(/Crypto products and NFTs are unregulated and can be highly risky/)).toBeVisible();
  await expect(section(page, "Returns").getByRole("row", { name: /^Bitcoin in rupees/ })).toContainText("+27.0%");
  await expect(page.getByRole("button", { name: "Can I buy crypto through Rajat Finance?" })).toBeVisible();
  await page.getByRole("link", { name: "Tax and rules in India" }).click();
  await expect(page).toHaveURL(/\/global-markets\/crypto#/);
  await expect(section(page, "Tax and rules in India")).toContainText("30%");
});

test("markets are compared in rupees or their own currency", async ({ page }) => {
  await visit(page, "/global-markets/compare");
  const table = section(page, "Returns over one month to ten years");
  await expect(table.getByRole("row", { name: /^UK/ })).toContainText("+3.0%");
  await page.getByRole("button", { name: "Own currency" }).click();
  await expect(table.getByRole("row", { name: /^UK/ })).toContainText("−4.0%");
  await table.getByRole("link", { name: "UK", exact: true }).click();
  await expect(page).toHaveURL(/\/global-markets\/uk$/);
});

test("an address that names nothing in a market is not found", async ({ page }) => {
  await visit(page, "/global-markets/us/no-such-company");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/no-such-company/i);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
