import { test, expect, type Page, type Route } from "@playwright/test";

// The dated market record. The stored figures are stubbed, so nothing here depends on live data.

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,HEAD,OPTIONS" };
const none = { count: 0, valued: 0, amount: null, list: [] };
const stock = (symbol: string, changePct: number | null) => ({ symbol, name: `${symbol} Limited`, close: 1234.5, changePct, valueCr: 56.78 });
const data = {
  indices: [{ name: "Nifty 50", close: 25274.85, changePct: -0.46 }], sectors: [{ name: "Nifty IT", close: 39000, changePct: 0.5 }],
  breadth: { advances: 1061, declines: 1877, unchanged: 54 },
  flows: { fii: null, dii: null, month: null }, fiiFutures: null,
  gainers: [stock("UPCO", 9.5)], losers: [stock("DOWNCO", -7.25)], traded: [stock("BIGCO", null)],
  unusual: { count: 1, list: [{ symbol: "BUSYCO", name: "Busy Company Limited", times: 12.3, valueCr: 40, changePct: 3 }] },
  extremes: null, orders: none, acquisitions: none, deals: { bulk: 0, block: 0, list: [] }, results: { count: 0, list: [] },
  coming: { events: [], ipos: [] },
  notices: { UPCO: [{ kind: "started", later: true, url: "https://nsearchives.nseindia.in/a.xml" }, { kind: "bulk_deal", count: 2 }] },
};
const SESSIONS = ["2026-12-29", "2026-12-28", "2026-11-30"];

async function stub(page: Page): Promise<void> {
  await page.route("**/rest/v1/daily_editions*", (route: Route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
    const params = new URL(route.request().url()).searchParams;
    const day = params.get("trade_date")?.replace("eq.", "");
    const found = day ? SESSIONS.filter((d) => d === day) : SESSIONS;
    const rows = params.get("select") === "trade_date"
      ? found.map((trade_date) => ({ trade_date }))
      : found.slice(0, 1).map((trade_date) => ({ trade_date, data, computed_at: `${trade_date}T18:45:00Z` }));
    return route.fulfill({ status: 200, headers: HEADERS, json: rows });
  });
}

test.beforeEach(async ({ page }) => {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await stub(page);
});

test("shows the latest session, says what is missing and links the earlier ones", async ({ page }) => {
  await page.goto("/daily");
  await expect(page.locator('[data-list-state="ready"]')).toBeVisible();
  await expect(page.getByText("Nifty 50 closed at 25,274.85, down 0.46%.")).toBeVisible();
  await expect(page.getByText("FII and DII cash figures for this day are not out yet.").first()).toBeVisible();
  await expect(page.getByRole("table", { name: "Biggest falls" })).toContainText("−7.25%");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.sphpnp.com/daily");
  await page.getByRole("link", { name: "Previous session, 28 Dec 2026" }).click();
  await expect(page).toHaveURL(/\/daily\/2026-12-28$/);
  await expect(page.getByRole("heading", { level: 1, name: "Market on 28 Dec 2026" })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.sphpnp.com/daily/2026-12-28");
});

test("sets a company's filings beside its move without calling them the reason", async ({ page }) => {
  await page.goto("/daily");
  const rises = page.getByRole("table", { name: "Biggest rises" });
  await expect(rises.getByRole("link", { name: "Expected to start" })).toHaveAttribute("href", "https://nsearchives.nseindia.in/a.xml");
  await expect(rises).toContainText("2 bulk deals");
  await expect(page.getByText("not given as the reason", { exact: false }).first()).toBeVisible();
});

test("says so when there is no page for a date", async ({ page }) => {
  await page.goto("/daily/2026-12-27");
  await expect(page.getByText("There is no page for this date.", { exact: false })).toBeVisible();
});

test("does not scroll sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/daily");
  await expect(page.locator('[data-list-state="ready"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
