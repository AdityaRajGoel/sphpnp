import { test, expect, type Page, type Route } from "@playwright/test";

// Official figures out ahead of the results: the page of every company, and one company's own section.
// The stored figures are stubbed, so nothing here depends on live data.

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const MONTHS = Array.from({ length: 26 }, (_, i) => new Date(Date.UTC(2024, 9 + i, 1)).toISOString().slice(0, 10)); // October 2024 to November 2026
const monthly = (symbol: string, metric: string, value: number, yearAgo: number | null) => ({ symbol, metric, points: MONTHS.map((m) => [m, value, yearAgo]) });
const INDICATORS = [
  monthly("LICI", "life_premium", 20_000, 16_000), monthly("LICI", "life_policies", 1_200_000, 1_500_000),
  monthly("HDFCLIFE", "life_premium", 3_000, 3_000), monthly("HDFCLIFE", "life_policies", 100_000, 100_000),
  monthly("*", "life_premium", 40_000, 32_000), monthly("*", "life_policies", 2_000_000, 2_000_000),
  monthly("SBICARD", "card_spend", 45_000, null), monthly("SBICARD", "cards", 23_000_000, null),
  monthly("MARUTI", "vehicles_car", 200_000, 160_000), monthly("M&M", "vehicles_car", 60_000, 80_000), monthly("M&M", "vehicles_tractor", 30_000, 30_000),
];
const UPDATES = [
  { news_id: "1", symbol: "MARUTI", subject: "Maruti Suzuki Production Volume: November 2026", attachment_url: "https://www.bseindia.com/xml-data/corpfiling/AttachHis/1.pdf", published_at: new Date().toISOString() },
  { news_id: "2", symbol: "LICI", subject: "Announcement under Regulation 30 (LODR)-Monthly Business Updates", attachment_url: "https://elsewhere.example/2.pdf", published_at: new Date().toISOString() },
];
const RESULT_DATES = [{ symbol: "HDFCLIFE", period_end: "2026-12-31", filed_at: "2027-01-15T10:00:00Z" }];

async function stub(page: Page, table: string, rows: (params: URLSearchParams) => unknown[]): Promise<void> {
  await page.route(`**/rest/v1/${table}*`, (route: Route) => route.fulfill(route.request().method() === "OPTIONS"
    ? { status: 200, headers: HEADERS } : { status: 200, headers: HEADERS, json: rows(new URL(route.request().url()).searchParams) }));
}
const wanted = (params: URLSearchParams): string[] | null => {
  const filter = params.get("symbol");
  return filter ? filter.replace(/^(eq\.|in\.\()|\)$/g, "").split(",").map((s) => s.replaceAll('"', "")) : null;
};

test.beforeEach(async ({ page }) => {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await stub(page, "company_indicators", (p) => INDICATORS.filter((r) => wanted(p)?.includes(r.symbol) ?? true));
  await stub(page, "company_updates", (p) => UPDATES.filter((u) => wanted(p)?.includes(u.symbol) ?? true));
  await stub(page, "stock_result_dates", () => RESULT_DATES);
  await stub(page, "corporate_calendar", () => [{ symbol: "LICI", event_date: "2099-02-05" }]);
});

test("sets each company's quarter so far beside the same months a year earlier", async ({ page }) => {
  await page.goto("/before-results");
  const life = page.getByRole("region", { name: "Life insurers, New business premium" });
  const lic = life.getByRole("row", { name: /LIC of India/ });
  await expect(lic).toContainText("₹40,000 crore");
  await expect(lic).toContainText("+25.0%");
  await expect(lic).toContainText("−20.0%");
  await expect(lic).toContainText("Due 5 Feb 2099");
  await expect(life.getByRole("row", { name: /HDFC Life/ })).toContainText("Out 15 Jan 2027");
  await expect(page.getByRole("heading", { name: "Credit card issuers" })).toBeVisible();
  // No figures stored for this group, so no empty table is drawn.
  await expect(page.getByRole("heading", { name: "Mutual fund houses" })).toHaveCount(0);
});

test("counts vehicles by maker, with a maker in every table it belongs to", async ({ page }) => {
  await page.goto("/before-results");
  const cars = page.getByRole("region", { name: "Carmakers, Cars registered" });
  await expect(cars.getByRole("row", { name: /Maruti Suzuki/ })).toContainText("4.00 lakh");
  await expect(cars.getByRole("row", { name: /Maruti Suzuki/ })).toContainText("+25.0%");
  await expect(cars.getByRole("row", { name: /Mahindra & Mahindra/ })).toContainText("−25.0%");
  await expect(page.getByRole("region", { name: "Tractor makers, Tractors registered" }).getByRole("row", { name: /Mahindra & Mahindra/ })).toContainText("60,000");
  await expect(page.getByRole("link", { name: "Federation of Automobile Dealers Associations" }).first()).toHaveAttribute("href", /fada\.in/);
});

test("links a company's update to its BSE filing and to nothing else", async ({ page }) => {
  await page.goto("/before-results");
  await expect(page.getByRole("link", { name: "Maruti Suzuki Production Volume: November 2026" })).toHaveAttribute("href", /bseindia\.com/);
  await expect(page.getByText("Monthly business update")).toBeVisible();
  await expect(page.getByRole("link", { name: "Monthly business update" })).toHaveCount(0);
});

test("offers to try again when the figures cannot be loaded", async ({ page }) => {
  let failing = true;
  await page.route("**/rest/v1/company_indicators*", (route) => (failing ? route.fulfill({ status: 500, headers: HEADERS, json: { message: "down" } }) : route.fallback()));
  await page.goto("/before-results");
  const retry = page.getByRole("main").getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  failing = false;
  await retry.click();
  await expect(page.getByRole("row", { name: /LIC of India/ })).toBeVisible();
});

test("fits a phone with the change in view", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/before-results");
  const change = page.getByRole("region", { name: "Life insurers, New business premium" }).getByRole("columnheader", { name: "Change", exact: true });
  await change.scrollIntoViewIfNeeded();
  const box = await change.boundingBox();
  expect(box && box.x + box.width).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
