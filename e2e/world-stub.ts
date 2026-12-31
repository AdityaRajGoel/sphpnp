import type { Page, Route } from "@playwright/test";

// A handful of listed companies answered the way PostgREST would, so the pages under
// /global-markets can be tested without live data. Only the filters the tests use are applied.
const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };

type Row = Record<string, string | number | boolean | null>;
const stock = (symbol: string, market: string, slug: string, name: string, over: Row = {}): Row => ({
  symbol, market, slug, name, sector: "technology", home: true, rank: 1, price: 100, currency: "USD", price_inr: 9_000, day: 1, year: 20, high52: 120, low52: 80,
  off_high: -16.7, off_low: 25, cap_usd: 50e9, cap_inr: 4.5e12, pe: 20, pb: 4, dividend_yield: 1, roe: 25, margin: 20, revenue_growth: 10, debt_equity: 0.4,
  turnover_usd: 5e8, volume_ratio: 1.1, vs_ma50: 2, vs_ma200: 5, next_results: "2099-01-29", results_estimated: true, as_of: "2026-12-24", updated_at: "2026-12-24T22:00:00Z", ...over,
});
export const STOCKS: Row[] = [
  stock("AAPL", "us", "apple", "Apple", { cap_usd: 3e12, price: 200, price_inr: 18_000 }),
  stock("005930.KS", "south-korea", "samsung-electronics", "Samsung Electronics", { cap_usd: 5e11, currency: "KRW", price: 180_000 }),
  stock("6920.T", "japan", "lasertec", "Lasertec", { cap_usd: 20e9, currency: "JPY", price: 37_230, price_inr: 21_383, day: -1.9, pe: 48 }),
  stock("7203.T", "japan", "toyota-motor", "Toyota Motor", { sector: "consumer-discretionary", cap_usd: 257e9, currency: "JPY", price: 3_540, price_inr: 2_033, day: 0.5, pe: 10 }),
];

const matches = (row: Row, column: string, test: string): boolean => {
  const value = row[column];
  const [op, wanted] = [test.slice(0, test.indexOf(".")), test.slice(test.indexOf(".") + 1)];
  if (op === "eq") return String(value) === wanted;
  if (op === "neq") return String(value) !== wanted;
  if (op === "in") return wanted.slice(1, -1).split(",").map((s) => s.replaceAll('"', "")).includes(String(value));
  if (value === null) return false;
  const [a, b] = typeof value === "number" ? [value, Number(wanted)] : [String(value), wanted];
  if (op === "gte") return a >= b;
  if (op === "lte") return a <= b;
  if (op === "gt") return a > b;
  if (op === "lt") return a < b;
  return true;
};
const COLUMNS = new Set(Object.keys(STOCKS[0]));
const orTest = (row: Row, or: string | null): boolean => {
  const words = [...(or ?? "").matchAll(/ilike\.["*%]*([^"*%,)]+)/g)].map((m) => m[1].toLowerCase());
  return words.length === 0 || words.some((w) => `${row.name} ${row.symbol}`.toLowerCase().includes(w));
};

function answerStocks(route: Route): Promise<void> {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: HEADERS });
  const params = new URL(route.request().url()).searchParams;
  const [column, direction] = (params.get("order") ?? "cap_usd.desc").split(",")[0].split(".");
  const rows = STOCKS
    .filter((row) => [...params].every(([key, test]) => !COLUMNS.has(key) || matches(row, key, test)) && orTest(row, params.get("or")))
    .sort((a, b) => (a[column]! < b[column]! ? -1 : 1) * (direction === "desc" ? -1 : 1));
  const single = route.request().headers().accept?.includes("vnd.pgrst.object");
  return route.fulfill({ status: 200, headers: { ...HEADERS, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` }, json: single ? rows[0] ?? null : rows });
}

const breadth = { companies: 100, rose: 60, fell: 40, cap_usd: 1e12, day: 0.4, year_median: 9, pe_median: 18, yield_median: 2, as_of: "2026-12-24", up_year: 70, with_year: 95 };
export async function stubWorldStocks(page: Page): Promise<void> {
  await page.route("**/rest/v1/world_stocks*", answerStocks);
  const answer = (rows: object[]) => (route: Route) => route.fulfill({ status: 200, headers: HEADERS, json: route.request().method() === "OPTIONS" ? {} : rows });
  // Left empty, so a page shows only what its test supplies; unanswered, these would come from the live site.
  for (const table of ["sec_companies", "sec_insider_trades", "market_reports", "macro_monthly"]) await page.route(`**/rest/v1/${table}*`, answer([]));
  await page.route("**/rest/v1/world_breadth*", answer([{ ...breadth, market: "japan", sector: null }, { ...breadth, market: "uk", sector: null }]));
  await page.route("**/rest/v1/world_sector_breadth*", answer([{ ...breadth, sector: "technology" }, { ...breadth, sector: "energy", companies: 50 }]));
}
