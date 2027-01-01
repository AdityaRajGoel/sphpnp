/**
 * The filters on the /markets/<slug> mover lists, as pure functions. NSE's own
 * gainers, losers and most-active lists stop at 20 rows, so a filter on those
 * ranks the whole universe again; its other lists are complete (or NSE's own
 * measure) and are narrowed as they stand.
 */
import { inScope, pickMovers, tradedValueCr, type CapBucket, type MoverList, type MoverRow, type MoverScope } from "@/lib/home-movers";
import type { Listing, Mover } from "@/lib/market-data";
import { indexBySlug, listSlug } from "@/lib/market-lists";
import { isPeriod, type Period } from "@/lib/periods";

export type ListFilter = MoverScope & { index: string | null; minValueCr: number; /** Gainers and losers only. */ period: Period };
export type MoverPool = {
  rows: readonly MoverRow[];
  caps: ReadonlyMap<string, CapBucket>;
  fno: ReadonlySet<string>;
  /** The chosen index's members, or null when no index is chosen. */
  members: ReadonlySet<string> | null;
};

export const NO_FILTER: ListFilter = { segment: "all", cap: "all", index: null, minValueCr: 0, period: "1d" };
/** Least traded value in the day, in ₹ crore. */
export const VALUE_FLOORS = [1, 10, 100];
const SEGMENTS: readonly string[] = ["fno", "cash"];
const CAPS: readonly string[] = ["large", "mid", "small"];
export const TOP_ROWS = 20;

/** The filter a link carries; anything it does not offer is ignored. */
export function readFilter(params: URLSearchParams): ListFilter {
  const period = params.get("period");
  const segment = params.get("segment") ?? "", cap = params.get("size") ?? "", floor = Number(params.get("traded"));
  return {
    segment: SEGMENTS.includes(segment) ? (segment as MoverScope["segment"]) : "all",
    cap: CAPS.includes(cap) ? (cap as CapBucket) : "all",
    index: indexBySlug(params.get("index") ?? undefined),
    minValueCr: VALUE_FLOORS.includes(floor) ? floor : 0,
    period: isPeriod(period) ? period : "1d",
  };
}

/** "?segment=fno&size=mid", or "" when nothing is filtered. */
export function filterSearch(f: ListFilter): string {
  const params = new URLSearchParams({
    ...(f.period !== "1d" && { period: f.period }),
    ...(f.segment !== "all" && { segment: f.segment }),
    ...(f.cap !== "all" && { size: f.cap }),
    ...(f.index && { index: listSlug(f.index) }),
    ...(f.minValueCr > 0 && { traded: String(f.minValueCr) }),
  }).toString();
  return params && `?${params}`;
}

export const isFiltered = (f: ListFilter): boolean => filterSearch(f) !== "";

export const inIndex = (pool: MoverPool) => (r: { symbol: string }) => pool.members === null || pool.members.has(r.symbol);

/** The top 20 of a list inside the filter, ranked from the whole universe. */
export function rankUniverse(pool: MoverPool, list: MoverList, f: ListFilter): Mover[] {
  const rows = pool.rows.filter((r) => inIndex(pool)(r) && tradedValueCr(r) >= f.minValueCr);
  return pickMovers(rows, pool.caps, pool.fno, { list, segment: f.segment, cap: f.cap }, TOP_ROWS)
    .map((r) => ({ symbol: r.symbol, name: r.name, price: r.price, change_pct: r.change_pct, value_cr: tradedValueCr(r), volume: r.volume, volume_vs_week: null }));
}

/** NSE's list, narrowed to the filter. A stock with no known traded value fails a traded-value filter. */
export function filterListed(movers: readonly Mover[], pool: MoverPool, f: ListFilter): Mover[] {
  const ours = new Map(f.minValueCr > 0 ? pool.rows.map((r) => [r.symbol, tradedValueCr(r)]) : []);
  return inScope(movers, pool.caps, pool.fno, f)
    .filter((m) => inIndex(pool)(m) && (f.minValueCr === 0 || (m.value_cr ?? ours.get(m.symbol) ?? 0) >= f.minValueCr));
}

/** A government bond's symbol, e.g. 698GR2054: coupon, issuer, year of maturity. */
const GOVERNMENT_BOND = /^\d{3,4}[A-Z]{2}\d{4}[A-Z]?$/;

/** NSE's list without the funds and bonds it mixes in, and with the company names it leaves out. A company too new for our lists stays. */
export function withListing(movers: Mover[], listing: Listing | undefined): Mover[] {
  return movers
    .filter((m) => !listing?.funds.has(m.symbol) && !GOVERNMENT_BOND.test(m.symbol))
    .map((m) => ({ ...m, name: m.name ?? listing?.names.get(m.symbol) ?? null }));
}
