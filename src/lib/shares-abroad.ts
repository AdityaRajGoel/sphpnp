import { SHARES_ABROAD, type ShareAbroad } from "@/data/shares-abroad";
import { supabase } from "@/integrations/supabase/client";
import { stocksBySymbol, type ListedStock } from "@/lib/world-stocks";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * The price of an Indian share in New York beside its price on NSE. Figures
 * only: a difference is shown, never called right or wrong.
 */

export type NseBar = { trade_date: string; close: number; turnover_lacs: number | null };
export type NewYorkQuote = Pick<ListedStock, "symbol" | "price" | "price_inr" | "turnover_usd" | "as_of" | "market" | "slug">;

/** About three months of sessions, the span New York's average covers. */
const AVERAGE_SESSIONS = 63;
/** An NSE close older than this beside the New York price is not a comparison. */
const MAX_DAYS_APART = 7;
/** A gap this wide is more likely a split or bonus our ratio has not caught up with. */
const MAX_BELIEVABLE_GAP = 40;
/** Stored monthly prices are split adjusted and NSE closes are not. */
const CHANGES_SHARE_COUNT = ["split", "bonus"];
const LAKH = 100_000;

export type Comparison = {
  share: ShareAbroad;
  dollars: number;
  /** The New York price in rupees for one Indian share. */
  rupeesPerShare: number;
  newYorkDate: string;
  nseClose: number;
  nseDate: string;
  gapPct: number;
  newYorkAverage: { dollars: number; rupees: number } | null;
  nseAverage: number | null;
  href: string;
};

const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / 86_400_000;

function averageRupees(bars: NseBar[]): number | null {
  const values = bars.flatMap((b) => (b.turnover_lacs && b.turnover_lacs > 0 ? [b.turnover_lacs * LAKH] : []));
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}

/** Null when either price is missing, the dates are too far apart or the gap is not believable. */
export function compareShare(share: ShareAbroad, quote: NewYorkQuote | undefined, bars: readonly NseBar[]): Comparison | null {
  if (!quote || !quote.price_inr || !(quote.price > 0)) return null;
  const upTo = bars.filter((b) => b.trade_date <= quote.as_of && b.close > 0).sort((a, b) => a.trade_date.localeCompare(b.trade_date));
  const last = upTo.at(-1);
  if (!last || daysBetween(last.trade_date, quote.as_of) > MAX_DAYS_APART) return null;
  const rupeesPerShare = quote.price_inr / share.sharesPerAds;
  const gapPct = (rupeesPerShare / last.close - 1) * 100;
  if (Math.abs(gapPct) > MAX_BELIEVABLE_GAP) return null;
  const rate = quote.price_inr / quote.price;
  return {
    share,
    dollars: quote.price,
    rupeesPerShare,
    newYorkDate: quote.as_of,
    nseClose: last.close,
    nseDate: last.trade_date,
    gapPct,
    newYorkAverage: quote.turnover_usd > 0 ? { dollars: quote.turnover_usd, rupees: quote.turnover_usd * rate } : null,
    nseAverage: averageRupees(upTo.slice(-AVERAGE_SESSIONS)),
    href: `/global-markets/${quote.market}/${quote.slug}`,
  };
}

export type StoredMonths = { growth: { from: string; inr: number[] } | null; lastInr: number | null; asOf: string | null };
export type ShareAction = { symbol: string; ex_date: string; action_type: string };
export type MonthGap = { month: string; gapPct: number };

const addMonths = (month: string, count: number): string => {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + count, 1)).toISOString().slice(0, 7);
};

/**
 * The gap at each month's last close. The stored series is an index of the rupee
 * price, so the last value (today's rupee price) turns it back into rupees. The
 * month still running is left out, and so is everything before a split or bonus.
 */
export function monthlyGaps(share: ShareAbroad, stored: StoredMonths | undefined, bars: readonly NseBar[], actions: readonly ShareAction[]): MonthGap[] {
  const growth = stored?.growth;
  const end = growth?.inr.at(-1);
  if (!growth || !end || !stored?.lastInr || !stored.asOf) return [];
  const closes = new Map<string, number>();
  for (const bar of [...bars].sort((a, b) => a.trade_date.localeCompare(b.trade_date))) {
    if (bar.close > 0) closes.set(bar.trade_date.slice(0, 7), bar.close);
  }
  const changedIn = actions
    .filter((a) => a.symbol === share.nse && CHANGES_SHARE_COUNT.includes(a.action_type))
    .reduce((latest, a) => (a.ex_date.slice(0, 7) > latest ? a.ex_date.slice(0, 7) : latest), "");
  const running = stored.asOf.slice(0, 7);
  return growth.inr.flatMap((value, i) => {
    const month = addMonths(growth.from, i);
    const close = closes.get(month);
    if (!close || month >= running || month < changedIn) return [];
    const gapPct = ((value / end) * stored.lastInr! / share.sharesPerAds / close - 1) * 100;
    return Math.abs(gapPct) > MAX_BELIEVABLE_GAP ? [] : [{ month, gapPct }];
  });
}

// ---- Reading -----------------------------------------------------------------

type Read<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const from = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export function loadNseBars(symbol: string, since?: string): Promise<NseBar[]> {
  return allPages<NseBar>((first, last) => {
    const query = from("eq_eod").select("trade_date,close,turnover_lacs").eq("symbol", symbol).eq("exchange", "NSE").eq("series", "EQ");
    return (since ? query.gte("trade_date", since) : query).order("trade_date").range(first, last) as unknown as Read<NseBar>;
  });
}

/** A date a few months back, enough for the average and the latest close. */
export const recentSince = (today: Date = new Date()): string => new Date(today.getTime() - 120 * 86_400_000).toISOString().slice(0, 10);

export async function loadComparison(share: ShareAbroad): Promise<Comparison | null> {
  const [quotes, bars] = await Promise.all([stocksBySymbol([share.us]), loadNseBars(share.nse, recentSince())]);
  return compareShare(share, quotes[0], bars);
}

export type AbroadReport = { rows: Comparison[]; months: { share: ShareAbroad; gaps: MonthGap[] }[] };

async function loadStoredMonths(symbols: string[]): Promise<Map<string, StoredMonths>> {
  const { data, error } = await from("world_instruments")
    .select("symbol,growth:stats->growth,lastInr:stats->last_inr,asOf:stats->>as_of")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  return new Map((data as unknown as (StoredMonths & { symbol: string })[]).map((r) => [r.symbol, r]));
}

async function loadShareActions(symbols: string[]): Promise<ShareAction[]> {
  const { data, error } = await from("fundamentals_corporate_actions").select("symbol,ex_date,action_type").in("symbol", symbols).in("action_type", CHANGES_SHARE_COUNT);
  if (error) throw new Error(error.message);
  return data as unknown as ShareAction[];
}

export async function loadAbroadReport(): Promise<AbroadReport> {
  const [quotes, bars, stored, actions] = await Promise.all([
    stocksBySymbol(SHARES_ABROAD.map((s) => s.us)),
    Promise.all(SHARES_ABROAD.map((s) => loadNseBars(s.nse))),
    // The month table is extra: the page stands without it.
    loadStoredMonths(SHARES_ABROAD.map((s) => s.us)).catch(() => new Map<string, StoredMonths>()),
    loadShareActions(SHARES_ABROAD.map((s) => s.nse)).catch(() => null),
  ]);
  return {
    rows: SHARES_ABROAD.flatMap((share, i) => compareShare(share, quotes.find((q) => q.symbol === share.us), bars[i]) ?? []),
    // Without the list of splits and bonuses the months cannot be trusted.
    months: actions ? SHARES_ABROAD.map((share, i) => ({ share, gaps: monthlyGaps(share, stored.get(share.us), bars[i], actions) })).filter((m) => m.gaps.length > 0) : [],
  };
}

// ---- Words -------------------------------------------------------------------

const two = (v: number): string => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (v: number): string => `₹${two(v)}`;
export const dollars = (v: number): string => `$${two(v)}`;
export const crore = (v: number): string => `₹${Math.round(v / 1e7).toLocaleString("en-IN")} crore`;
export const millionDollars = (v: number): string => `$${Math.round(v / 1e6).toLocaleString("en-US")} million`;
/** "+1.3%", "−0.4%", "0.0%". */
export function gapText(pct: number): string {
  const size = Math.abs(pct).toFixed(1);
  return `${size === "0.0" ? "" : pct > 0 ? "+" : "−"}${size}%`;
}
export const monthName = (month: string): string => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
export const dayName = (date: string): string => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
