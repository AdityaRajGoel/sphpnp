/**
 * The one estimated price shown for an unlisted company, picked from the feeds' quotes. The page
 * and the nightly price history share this, so a chart always ends on the figure beside it.
 */
import { companyKey } from "./unlisted-sources.ts";

export interface EstimateQuote { price: number; fetched_at: string; as_of: string | null }
export interface Estimate { price: number; asOf: string }

/** How old a collected quote may be before it stops counting as current. */
export const QUOTE_STALE_AFTER_DAYS = 3;
/** Below this a dealer's "price" is a placeholder for "price on request" (one feed lists ₹0.01). */
const PLACEHOLDER_PRICE_BELOW = 0.1;

export function isQuoteStale(fetchedAt: string, now = Date.now()): boolean {
  const ts = Date.parse(fetchedAt);
  // An unparseable timestamp is treated as stale: a quote we cannot date is not current.
  if (!Number.isFinite(ts)) return true;
  return now - ts > QUOTE_STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** "2026-12-18T02:30:00Z" -> "2026-12-18", the date in India. */
const istDate = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** The latest current, real price; on one date, the lowest. The quote's own date counts, else the day it was collected (IST). */
export function currentEstimate(quotes: readonly EstimateQuote[], now = Date.now()): Estimate | null {
  return quotes
    .filter((q) => Number.isFinite(q.price) && q.price >= PLACEHOLDER_PRICE_BELOW && !isQuoteStale(q.fetched_at, now))
    .map((q) => ({ price: q.price, asOf: q.as_of ?? istDate(q.fetched_at) }))
    .sort((a, b) => b.asOf.localeCompare(a.asOf) || a.price - b.price)[0] ?? null;
}

export interface PriceHistoryRow { match_key: string; price_date: string; price: number }

/** One history row per company still unlisted, dated as its estimate is. */
export function priceHistoryRows(
  quotes: ReadonlyArray<EstimateQuote & { company_name: string }>,
  listed: ReadonlySet<string>,
  now = Date.now(),
): PriceHistoryRow[] {
  const byCompany = new Map<string, EstimateQuote[]>();
  for (const q of quotes) {
    const key = companyKey(q.company_name);
    if (key && !listed.has(key)) byCompany.set(key, [...(byCompany.get(key) ?? []), q]);
  }
  const today = istDate(new Date(now).toISOString());
  return [...byCompany].flatMap(([match_key, own]) => {
    const estimate = currentEstimate(own, now);
    // A dealer's date in the future is a typing error, not tomorrow's price.
    return estimate && estimate.asOf <= today ? [{ match_key, price_date: estimate.asOf, price: estimate.price }] : [];
  });
}
