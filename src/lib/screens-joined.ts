import type { QueryClient } from "@tanstack/react-query";
import { insiderBoard, type BoardTrade } from "@/lib/insider-board";
import { fixed, MAX_ROWS, monthYear, newest, readAll, STALE_MS } from "@/lib/screens-shared";
import type { LiteRow, ScreenResult, ScreenRow, TradedValue } from "@/lib/screens";

/** Screens that put two kinds of stored data side by side. Each rule's words are in the registry in screens.ts. */

export const RESULT_QUARTERS = 4;
export const DIVIDEND_YEARS = 10;
export const TRADED_MIN_CR = 1;
export const PROMOTER_DAYS = 60;

const cached = <T,>(qc: QueryClient, key: string, read: () => Promise<T>) => qc.fetchQuery({ queryKey: ["screens", key], queryFn: read, staleTime: STALE_MS });

// ---- Orders announced against a year's sales ---------------------------------

export type OrderTotal = { symbol: string; company: string | null; valued: number; amount: number | null; since: string | null; latest?: string };
export type YearSales = { symbol: string; year_end: string; sales: number };

const crore = (rupees: number) => rupees / 1e7;

export function ordersAboveSales(totals: readonly OrderTotal[], sales: readonly YearSales[]): ScreenRow[] {
  const year = new Map(sales.map((s) => [s.symbol, s]));
  return totals.flatMap((t) => {
    const y = year.get(t.symbol);
    if (!y || t.amount === null || !(y.sales > 0) || t.amount <= y.sales) return [];
    const times = Math.round((t.amount / y.sales) * 100) / 100;
    const orders = t.valued === 1 ? "1 order" : `${t.valued} orders`;
    return [{ symbol: t.symbol, name: t.company, metric: times, display: `${fixed(times)}x`, detail: `${orders} worth ₹${fixed(crore(t.amount))} Cr, against sales of ₹${fixed(crore(y.sales))} Cr in the year to ${monthYear(y.year_end)}` }];
  }).sort((a, b) => b.metric - a.metric || a.symbol.localeCompare(b.symbol)).slice(0, MAX_ROWS);
}

export async function loadOrdersAboveSales(): Promise<ScreenResult> {
  const totals = await readAll<OrderTotal>("company_order_totals", "symbol,company,valued,amount,since,latest", ["symbol"]);
  if (totals.length === 0) return { rows: [], asOf: null };
  const sales = await readAll<YearSales>("company_yearly_sales", "symbol,year_end,sales", ["symbol"], (q) => q.in("symbol", totals.map((t) => t.symbol)));
  return { rows: ordersAboveSales(totals, sales), asOf: newest(totals.flatMap((t) => (t.latest ? [t.latest] : []))) };
}

// ---- Sales and profit up, quarter after quarter ------------------------------

export type ResultRun = { symbol: string; company_name: string | null; quarters: number; quarter_end: string; sales: number; sales_before: number; profit: number; profit_before: number };

export function resultRunRows(runs: readonly ResultRun[]): ScreenRow[] {
  return runs.filter((r) => r.quarters >= RESULT_QUARTERS)
    .sort((a, b) => b.quarters - a.quarters || b.sales - a.sales || a.symbol.localeCompare(b.symbol))
    .slice(0, MAX_ROWS)
    .map((r) => ({
      symbol: r.symbol, name: r.company_name, metric: r.quarters, display: `${r.quarters} quarters`,
      detail: `Quarter to ${monthYear(r.quarter_end)}: sales ₹${fixed(r.sales)} Cr (a year before ₹${fixed(r.sales_before)} Cr), net profit ₹${fixed(r.profit)} Cr (₹${fixed(r.profit_before)} Cr)`,
    }));
}

export async function loadResultRuns(): Promise<ScreenResult> {
  const runs = await readAll<ResultRun>("results_up_runs", "symbol,company_name,quarters,quarter_end,sales,sales_before,profit,profit_before", ["symbol"]);
  return { rows: resultRunRows(runs), asOf: newest(runs.map((r) => r.quarter_end)) };
}

// ---- A dividend every year ---------------------------------------------------

export type DividendRun = { symbol: string; company_name: string | null; years: number; year_end: string; payout_pct: number };

/** Longest run first, then the larger company: an alphabetical cut at 200 would hide most of the alphabet. */
export function dividendRunRows(runs: readonly DividendRun[], caps: ReadonlyMap<string, number>): ScreenRow[] {
  return runs.filter((r) => r.years >= DIVIDEND_YEARS)
    .sort((a, b) => b.years - a.years || (caps.get(b.symbol) ?? 0) - (caps.get(a.symbol) ?? 0) || a.symbol.localeCompare(b.symbol))
    .slice(0, MAX_ROWS)
    .map((r) => ({ symbol: r.symbol, name: r.company_name, metric: r.years, display: `${r.years} years`, detail: `Paid out ${fixed(r.payout_pct, 0)}% of profit in the year to ${monthYear(r.year_end)}` }));
}

export async function loadDividendRuns(lite: Promise<LiteRow[]>): Promise<ScreenResult> {
  const [runs, prices] = await Promise.all([readAll<DividendRun>("dividend_year_runs", "symbol,company_name,years,year_end,payout_pct", ["symbol"]), lite]);
  const caps = new Map(prices.map((p) => [p.symbol, p.market_cap_cr ?? 0]));
  return { rows: dividendRunRows(runs, caps), asOf: newest(runs.map((r) => r.year_end)) };
}

// ---- A 52-week high on more trading than usual -------------------------------

export function highsOnMoreTrading(prices: readonly LiteRow[], traded: readonly TradedValue[]): ScreenRow[] {
  const bySymbol = new Map(traded.map((t) => [t.symbol, t]));
  return prices.flatMap((p) => {
    const t = bySymbol.get(p.symbol);
    if (p.close === null || p.high_52 === null || p.close < p.high_52) return [];
    if (!t || t.trade_date !== p.trade_date || t.value_cr <= t.average_cr || t.value_cr < TRADED_MIN_CR) return [];
    return [{ symbol: p.symbol, name: t.name, metric: t.times, display: `${fixed(t.times, 1)}x`, detail: `Close ₹${fixed(p.close)}; ₹${fixed(t.value_cr)} Cr traded, against ₹${fixed(t.average_cr)} Cr on average` }];
  }).sort((a, b) => b.metric - a.metric || a.symbol.localeCompare(b.symbol)).slice(0, MAX_ROWS);
}

export async function loadHighsOnMoreTrading(lite: Promise<LiteRow[]>): Promise<ScreenResult> {
  const [prices, traded] = await Promise.all([
    lite,
    readAll<TradedValue>("traded_value_ratios", "symbol,name,trade_date,value_cr,average_cr,times", ["symbol"], (q) => q.gte("times", 1).gte("value_cr", TRADED_MIN_CR)),
  ]);
  return { rows: highsOnMoreTrading(prices, traded), asOf: prices[0]?.trade_date ?? null };
}

// ---- Promoters buying in the market ------------------------------------------

/** Promoters and the promoter group only, market trades only, bought more than sold. */
export function promoterBuys(trades: readonly BoardTrade[]): ScreenRow[] {
  const theirs = trades.filter((t) => /promoter/i.test(t.category ?? ""));
  return insiderBoard(theirs, MAX_ROWS).buying.map((n) => ({
    symbol: n.symbol, name: null, metric: Math.round(n.net / 1e5) / 100, display: `₹${fixed(n.net / 1e7)} Cr`,
    detail: `Bought ₹${fixed(n.bought / 1e7)} Cr and sold ₹${fixed(n.sold / 1e7)} Cr, in ${n.trades === 1 ? "1 disclosed trade" : `${n.trades} disclosed trades`}`,
  }));
}

export async function loadPromoterBuys(qc: QueryClient, read: (days: number) => Promise<BoardTrade[]>, today: string): Promise<ScreenResult> {
  const trades = await cached(qc, "promoter-trades", () => read(PROMOTER_DAYS));
  // Dated by the newest trade held, so a feed that stops does not look fresh.
  const newest = trades.reduce((latest, t) => (t.traded_to && t.traded_to > latest ? t.traded_to : latest), "");
  return { rows: promoterBuys(trades), asOf: newest || today };
}
