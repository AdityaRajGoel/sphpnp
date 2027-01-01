/**
 * The home page's movers table and breadth panel, as pure functions over the
 * screener's quote rows (live and end-of-day alike). No React, no fetching:
 * the component loads the rows, these decide what is shown.
 */

import { priceSession } from "@/lib/price-session";

export type MoverRow = {
  symbol: string;
  name: string;
  price: number;
  change_pct: number;
  /** ₹ crore. */
  market_cap: number;
  volume: number;
  high_52: number;
  low_52: number;
  /** The session's range on live rows; 0 or absent on end-of-day rows. */
  day_high?: number;
  day_low?: number;
  updated_at: string;
};

export type CapBucket = "large" | "mid" | "small";
export type MoverList = "gainers" | "losers" | "active";
/** "cash" is a stock that trades in the cash market only, with no futures or options on it. */
export type MoverScope = { segment: "all" | "fno" | "cash"; cap: "all" | CapBucket };
export type MoverFilter = MoverScope & { list: MoverList };
export type BreadthCounts = { total: number; advances: number; declines: number; unchanged: number; highs: number; lows: number };

const LARGE_RANKS = 100;
const MID_RANKS = 250;
const IST_OFFSET_MS = 5.5 * 3_600_000;
const CRORE = 10_000_000;

/**
 * SEBI's size categories by market-cap rank: 1-100 large, 101-250 mid, the rest small.
 * ponytail: ranks within the tracked universe (~2,100 NSE stocks), not AMFI's half-yearly
 * list; import AMFI's list if exactness matters.
 */
export function capBuckets(rows: readonly MoverRow[]): Map<string, CapBucket> {
  const ranked = rows.filter((r) => r.market_cap > 0).sort((a, b) => b.market_cap - a.market_cap);
  return new Map(ranked.map((r, i): [string, CapBucket] => [r.symbol, i < LARGE_RANKS ? "large" : i < MID_RANKS ? "mid" : "small"]));
}

/** The calendar date in India of an ISO timestamp, or null when it does not parse. */
export function istDate(iso: string): string | null {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10) : null;
}

/**
 * Priced rows from the freshest session in the set, so yesterday's end-of-day
 * moves never sit beside today's live ones.
 */
export function latestSession<T extends MoverRow>(rows: readonly T[]): T[] {
  // Thousands of rows share a handful of refresh times.
  const sessions = new Map<string, string | null>();
  const sessionOf = (stamp: string): string | null => {
    if (!sessions.has(stamp)) sessions.set(stamp, Number.isFinite(Date.parse(stamp)) ? priceSession(stamp) : null);
    return sessions.get(stamp) ?? null;
  };
  const dated = rows.flatMap((r) => {
    const day = r.price > 0 ? sessionOf(r.updated_at) : null;
    return day ? [{ r, day }] : [];
  });
  const latest = dated.reduce((max, d) => (d.day > max ? d.day : max), "");
  return dated.filter((d) => d.day === latest).map((d) => d.r);
}

/** ₹ crore traded: price times shares. */
export const tradedValueCr = (r: MoverRow): number => (r.price * r.volume) / CRORE;

const inSegment = (symbol: string, fno: ReadonlySet<string>, segment: MoverScope["segment"]) =>
  segment === "all" || fno.has(symbol) === (segment === "fno");

/** The rows inside a segment and size filter. */
export function inScope<T extends { symbol: string }>(rows: readonly T[], caps: ReadonlyMap<string, CapBucket>, fno: ReadonlySet<string>, scope: MoverScope): T[] {
  return rows.filter((r) => inSegment(r.symbol, fno, scope.segment) && (scope.cap === "all" || caps.get(r.symbol) === scope.cap));
}

/** The top n of one list inside a filter. Inputs are left as they were. */
export function pickMovers<T extends MoverRow>(
  rows: readonly T[],
  caps: ReadonlyMap<string, CapBucket>,
  fno: ReadonlySet<string>,
  filter: MoverFilter,
  n = 10,
): T[] {
  const pool = inScope(rows, caps, fno, filter);
  const sorted =
    filter.list === "gainers"
      ? pool.filter((r) => r.change_pct > 0).sort((a, b) => b.change_pct - a.change_pct)
      : filter.list === "losers"
        ? pool.filter((r) => r.change_pct < 0).sort((a, b) => a.change_pct - b.change_pct)
        : pool.filter((r) => r.volume > 0).sort((a, b) => tradedValueCr(b) - tradedValueCr(a));
  return sorted.slice(0, n);
}

/**
 * A live high_52 already includes today's high, so a stock that set a new high this
 * session and eased off is caught by its day's high, not its price. Rows without a
 * session range (end of day) fall back to the price.
 */
const atHigh = (r: MoverRow) => r.high_52 > 0 && Math.max(r.price, Number(r.day_high) || 0) >= r.high_52;
const atLow = (r: MoverRow) => r.low_52 > 0 && Math.min(r.price, Number(r.day_low) || r.price) <= r.low_52;

/** Advances, declines, and stocks that touched a 52-week extreme in the session. */
export function breadthCounts(rows: readonly MoverRow[]): BreadthCounts {
  return rows.reduce<BreadthCounts>(
    (acc, r) => ({
      total: acc.total + 1,
      advances: acc.advances + (r.change_pct > 0 ? 1 : 0),
      declines: acc.declines + (r.change_pct < 0 ? 1 : 0),
      unchanged: acc.unchanged + (r.change_pct === 0 ? 1 : 0),
      highs: acc.highs + (atHigh(r) ? 1 : 0),
      lows: acc.lows + (atLow(r) ? 1 : 0),
    }),
    { total: 0, advances: 0, declines: 0, unchanged: 0, highs: 0, lows: 0 },
  );
}
