import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * Borrowed money and borrowed shares: brokers' loans under the margin trading facility, shares lent
 * through the exchange, and the least a buyer must put up. Tables filled by sync-nse-extras.
 */

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const DAY_MS = 86_400_000;

/** One stock on one day, for shares that go back on one date. `value`, `high` and `low` are fees in rupees. */
export type Loan = { symbol: string; as_of: string; returns_on: string; shares: number; value: number; high: number; low: number; deals: number };
/** `price` is that day's close; the fee as a share of it is null when the close is not held. */
export type LoanRow = Loan & { fee: number; price: number | null; feePct: number | null; worth: number | null };
export type MarginRate = { as_of: string; var_pct: number; extreme_pct: number; extra_pct: number; total_pct: number };
export type FundedStock = { symbol: string; shares: number; amount: number; /** Change in shares funded since the earlier day, in per cent. */ change: number | null };
export type FundingBoard = { as_of: string; since: string | null; closing: number; opening: number; stocks: FundedStock[] };

const LOAN_COLUMNS = "symbol,as_of,returns_on,shares,value,high,low,deals";

export function withPrice(loan: Loan, price: number | null): LoanRow {
  const fee = loan.value / loan.shares;
  return { ...loan, fee, price, feePct: price ? (fee / price) * 100 : null, worth: price ? price * loan.shares : null };
}

async function newestDay(name: string): Promise<string | null> {
  const { data, error } = await table(name).select("as_of").order("as_of", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as unknown as { as_of: string } | undefined)?.as_of ?? null;
}

async function closesOn(day: string, symbols: string[]): Promise<Map<string, number>> {
  if (symbols.length === 0) return new Map();
  const { data, error } = await table("eq_eod").select("symbol,close").eq("exchange", "NSE").eq("series", "EQ").eq("trade_date", day).in("symbol", symbols).limit(1000);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as unknown as { symbol: string; close: number | null }[]).flatMap((r) => (r.close ? [[r.symbol, Number(r.close)] as const] : [])));
}

/** Every loan of the newest day, by the worth of the shares lent. */
export async function loadLendingBoard(): Promise<{ as_of: string; rows: LoanRow[] } | null> {
  const as_of = await newestDay("nse_share_lending");
  if (!as_of) return null;
  const loans = await allPages<Loan>((a, b) => table("nse_share_lending").select(LOAN_COLUMNS).eq("as_of", as_of).order("symbol").order("returns_on").range(a, b) as never);
  const closes = await closesOn(as_of, [...new Set(loans.map((l) => l.symbol))]);
  return { as_of, rows: loans.map((l) => withPrice(l, closes.get(l.symbol) ?? null)).sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0)) };
}

/** The newest day this stock's shares were lent, and whether that is the market's newest day. */
export async function loadStockLending(symbol: string): Promise<{ as_of: string; rows: LoanRow[]; daysTraded: number } | null> {
  const { data, error } = await table("nse_share_lending").select(LOAN_COLUMNS).eq("symbol", symbol).order("as_of", { ascending: false }).order("returns_on").limit(400);
  if (error) throw new Error(error.message);
  const loans = (data ?? []) as unknown as Loan[];
  if (!loans[0]) return null;
  const { as_of } = loans[0];
  const price = (await closesOn(as_of, [symbol])).get(symbol) ?? null;
  return { as_of, rows: loans.filter((l) => l.as_of === as_of).map((l) => withPrice(l, price)), daysTraded: new Set(loans.map((l) => l.as_of)).size };
}

export async function loadMarginRate(symbol: string): Promise<MarginRate | null> {
  const { data, error } = await table("nse_margin_rates").select("as_of,var_pct,extreme_pct,extra_pct,total_pct").eq("symbol", symbol).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as unknown as MarginRate | undefined) ?? null;
}

type Funded = { symbol: string; shares: number; amount: number };

/** Each stock beside the same stock on the earlier day; no change across a split or bonus, or for one that was not there. */
export function fundedStocks(now: Funded[], before: Funded[], shareCountChanged: ReadonlySet<string>): FundedStock[] {
  const then = new Map(before.map((r) => [r.symbol, r.shares]));
  return now.map((r) => {
    const was = then.get(r.symbol);
    return { symbol: r.symbol, shares: r.shares, amount: r.amount, change: was && !shareCountChanged.has(r.symbol) ? ((r.shares - was) / was) * 100 : null };
  }).sort((a, b) => b.amount - a.amount);
}

const WEEK_DAYS = 7;
const fundingOn = (day: string) => allPages<Funded>((a, b) => table("nse_margin_funding").select("symbol,shares,amount").eq("as_of", day).order("symbol").range(a, b) as never);

/** Every stock funded on the newest day, with the change since a week before. */
export async function loadFundingBoard(): Promise<FundingBoard | null> {
  const { data, error } = await table("nse_margin_funding_totals").select("as_of,opening,closing").order("as_of", { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  const days = (data ?? []) as unknown as { as_of: string; opening: number; closing: number }[];
  const [latest] = days;
  if (!latest) return null;
  const since = days.find((d) => Date.parse(d.as_of) <= Date.parse(latest.as_of) - WEEK_DAYS * DAY_MS)?.as_of ?? null;
  const [now, before, changed] = await Promise.all([
    fundingOn(latest.as_of),
    since ? fundingOn(since) : [],
    since ? table("fundamentals_corporate_actions").select("symbol").in("action_type", ["split", "bonus"]).gt("ex_date", since).lte("ex_date", latest.as_of).limit(500) : { data: [], error: null },
  ]);
  if (changed.error) throw new Error(changed.error.message);
  const symbols = new Set(((changed.data ?? []) as unknown as { symbol: string }[]).map((r) => r.symbol));
  return { as_of: latest.as_of, since, closing: Number(latest.closing), opening: Number(latest.opening), stocks: fundedStocks(now, before, symbols) };
}
