import { test, expect, type Page, type Route } from "@playwright/test";

// A sector page's added blocks. Every read is stubbed, so nothing here depends on live data.

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,HEAD,OPTIONS" };
const now = new Date();
const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
const stamp = now.toISOString();
const quote = (symbol: string, name: string, sector: string, changePct: number, cap: number) => ({
  symbol, name, sector, price: 100, change: 1, change_pct: changePct, market_cap: cap, pe: 20, high_52: 120, low_52: 80,
  volume: 1000, day_high: 101, day_low: 99, open_price: 100, prev_close: 99, updated_at: stamp,
});
const QUOTES = [quote("UPCO", "Up Motors", "Auto", 2, 300), quote("DOWNCO", "Down Tyres", "Auto", -1, 100), quote("BANKCO", "Some Bank", "Banking", 0.5, 500)];

const TABLES: Record<string, unknown[]> = {
  screener_stocks: QUOTES,
  company_indicators: [{ symbol: "*", metric: "vehicles_car", points: [[`${day(-40).slice(0, 7)}-01`, 473673, 427751]] }],
  fpi_sector_fortnightly: [{ fortnight_end: day(-15), sector: "Automobile and Auto Components", equity_net_cr: 1709, equity_auc_cr: 563158 }],
  company_events: [{ event_key: "e1", symbol: "UPCO", company: "Up Motors Limited", kind: "capacity", event_date: day(-3), filed_at: `${day(-3)}T10:00:00Z`, party: null, amount: null, title: "A second line at Pune", detail: null, is_update: false, extra: {}, source_url: "https://example.com/filing.pdf" }],
  corporate_calendar: [{ event_key: "c1", symbol: "DOWNCO", company: "Down Tyres Limited", event_date: day(10), purpose: "Financial Results", detail: null, source: "nse" }],
};

async function stub(page: Page, broken: string[] = []): Promise<void> {
  // The static universe file would answer before the tables do.
  await page.route("**/data/screener-universe*", (route: Route) => route.fulfill({ status: 404, body: "" }));
  await page.route("**/rest/v1/**", (route: Route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    if (broken.includes(name)) return route.fulfill({ status: 500, headers: HEADERS, json: { message: "down" } });
    return route.fulfill({ status: 200, headers: HEADERS, json: TABLES[name] ?? [] });
  });
  await page.route("**/functions/v1/**", (route: Route) => route.fulfill({ status: 200, headers: HEADERS, json: {} }));
}

test.beforeEach(async ({ page }) => {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
});

test("shows the sector's figures above its stocks", async ({ page }) => {
  await stub(page);
  await page.goto("/sectors/auto");
  await expect(page.locator('[data-list-state="ready"]')).toBeVisible();
  for (const name of ["The sector in figures", "Vital signs", "Foreign investors", "Announced lately", "Results and events ahead"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("list", { name: /Biggest rises in Auto/ })).toContainText("Up Motors");
  await expect(page.getByRole("table", { name: "Foreign investors" })).toContainText("Bought");
  await expect(page.getByRole("navigation", { name: "Sectors" }).getByRole("link", { name: /Banking/ })).toBeVisible();
});

test("a block whose read fails is left out and the list still shows", async ({ page }) => {
  await stub(page, ["fpi_sector_fortnightly", "company_events"]);
  await page.goto("/sectors/auto");
  await expect(page.locator('[data-list-state="ready"]')).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vital signs" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Foreign investors" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Announced lately" })).toHaveCount(0);
  await expect(page.getByRole("table", { name: /All Auto stocks/ })).toBeVisible();
});

test("does not scroll sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stub(page);
  await page.goto("/sectors/auto");
  await expect(page.getByRole("heading", { name: "Results and events ahead" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
