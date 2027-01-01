/**
 * IPO listing performance derived from exchange bars, for issues whose catalogue
 * row carries no listing price.
 *
 * On its first day an IPO trades through NSE's special pre-open session, whose
 * single equilibrium price is the day's open (NSE member FAQ, special pre-open
 * session). So the listing price is the open of the first bar on or after the
 * listing date, and the listing gain is that open against the issue price.
 */
import { NO_PRICE_EFFECT, parseAdjustmentRatio, type CorporateAction } from "./price-analytics.ts";

export type NseIpoLink = { symbol: string; ipo_slug: string | null; issue_price: number | null; listing_date: string | null };
export type EodBar = { symbol: string; trade_date: string; open: number | null; close: number | null };

export type ListingPerformance = {
  listing_price: number;
  listing_gain_pct: number;
  listing_day_close: number | null;
  listing_day_close_gain_pct: number | null;
  latest_close: number | null;
  latest_close_date: string | null;
  gain_since_issue_pct: number | null;
  /** What one share of the IPO has become through splits and bonus shares. */
  shares_since_issue: number | null;
  nse_symbol: string;
};

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const pct = (now: number, base: number) => (now / base - 1) * 100;

export type ShareAction = CorporateAction & { symbol: string };
/**
 * How many shares one share held after the listing day has become by `to`. Null after a rights issue or a
 * demerger, whose effect on the price is not in the exchange's line: no figure is better than a wrong one.
 */
export function sharesSince(actions: readonly ShareAction[], symbol: string, listed: string, to: string): number | null {
  const own = actions.filter((a) => a.symbol === symbol && a.ex_date > listed && a.ex_date <= to && !NO_PRICE_EFFECT.test(`${a.action_type ?? ""} ${a.description ?? ""}`));
  // The exchanges' lists overlap: one event stands twice under the same date and ratio.
  const ratios = new Map(own.map((a) => { const ratio = parseAdjustmentRatio(a); return [`${a.ex_date}|${ratio}`, ratio]; }));
  return [...ratios.values()].reduce<number | null>((product, ratio) => (product === null || ratio === null ? null : product * ratio), 1);
}

/** Performance for one issue from its own bars (any order). Null when the listing bar or issue price is missing. */
export function listingPerformance(link: NseIpoLink, bars: readonly EodBar[], actions: readonly ShareAction[] = []): ListingPerformance | null {
  if (!positive(link.issue_price) || !link.listing_date) return null;
  const own = bars
    .filter((b) => b.symbol === link.symbol && b.trade_date >= link.listing_date!)
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date));
  const first = own[0];
  // A first bar more than a week after the listing date is a later session, not the listing.
  if (!first || !positive(first.open)) return null;
  if (Date.parse(`${first.trade_date}T00:00:00Z`) - Date.parse(`${link.listing_date}T00:00:00Z`) > 7 * 86_400_000) return null;
  const last = [...own].reverse().find((b) => positive(b.close)) ?? null;
  const shares = last ? sharesSince(actions, link.symbol, first.trade_date, last.trade_date) : null;
  return {
    listing_price: first.open,
    listing_gain_pct: pct(first.open, link.issue_price),
    listing_day_close: positive(first.close) ? first.close : null,
    listing_day_close_gain_pct: positive(first.close) ? pct(first.close, link.issue_price) : null,
    latest_close: last?.close ?? null,
    latest_close_date: last?.trade_date ?? null,
    gain_since_issue_pct: last && positive(last.close) && shares !== null ? pct(last.close * shares, link.issue_price) : null,
    shares_since_issue: shares,
    nse_symbol: link.symbol,
  };
}

/** One map from catalogue slug to performance, for every linked issue that has bars. */
export function performanceBySlug(links: readonly NseIpoLink[], bars: readonly EodBar[], actions: readonly ShareAction[] = []): Map<string, ListingPerformance> {
  const out = new Map<string, ListingPerformance>();
  for (const link of links) {
    if (!link.ipo_slug) continue;
    const perf = listingPerformance(link, bars, actions);
    if (perf) out.set(link.ipo_slug, perf);
  }
  return out;
}

type StoredListing = { listing_price: number | null; listing_gain_pct: number | null };
export type PageListing = Omit<ListingPerformance, "listing_price" | "listing_gain_pct" | "nse_symbol" | "shares_since_issue"> & StoredListing & { listing_exchange: string | null };

/**
 * The listing figures a page shows, all from one place. NSE's own bars come first: they are read
 * anew each time, while the catalogue's price and the figures copied from an issue's page stay as
 * they were (seven IPOs showed a "latest close" up to six days old, Dec 2026).
 */
export function listingFigures(stored: StoredListing, nse: ListingPerformance | null, page: Partial<PageListing> | null) {
  if (nse) return { ...nse, listing_exchange: "NSE" };
  return {
    listing_price: stored.listing_price ?? page?.listing_price ?? null,
    listing_gain_pct: stored.listing_gain_pct ?? page?.listing_gain_pct ?? null,
    listing_day_close: page?.listing_day_close ?? null,
    listing_day_close_gain_pct: page?.listing_day_close_gain_pct ?? null,
    latest_close: page?.latest_close ?? null,
    latest_close_date: page?.latest_close_date ?? null,
    gain_since_issue_pct: page?.gain_since_issue_pct ?? null,
    shares_since_issue: null,
    listing_exchange: page?.listing_exchange ?? null,
    nse_symbol: null,
  };
}

/**
 * The issue page's figures when NSE's prices could not be read just now. The listing day does not
 * change, but the last close copied from the page can be days old, and showed as if it were current.
 */
export const withoutLatestClose = <T extends Partial<PageListing>>(page: T | null) =>
  page && { ...page, latest_close: null, latest_close_date: null, gain_since_issue_pct: null };
