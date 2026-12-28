/**
 * What a foreign exchange-traded fund costs, how large it is and what it holds,
 * from Yahoo's quoteSummary modules (read 28 Dec 2026).
 *
 * Left out on purpose: the maturity and duration Yahoo gives for bond funds. It
 * says 7.7 years for a fund that holds only bonds of twenty years and more.
 */
import { WORLD_SECTORS } from "./world-stocks.ts";

export const FUND_MODULES = "topHoldings,fundProfile,summaryDetail,defaultKeyStatistics";

export type Holding = { symbol: string | null; name: string; pct: number };
export type Fund = {
  family: string | null;
  category: string | null;
  /** Percent of the money invested, taken each year. */
  cost: number | null;
  /** In `currency`, every share class together. */
  assets: number | null;
  currency: string;
  yield_pct: number | null;
  since: string | null;
  pe: number | null;
  holdings: Holding[];
  /** Sector slugs as in world_stocks, largest first. */
  sectors: [slug: string, pct: number][];
};

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? v as Json : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
/** Yahoo wraps a figure as {raw, fmt}, and sends {} for one it does not have. */
const figure = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : object(v).raw;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const positive = (v: unknown): number | null => { const n = figure(v); return n !== null && n > 0 ? n : null; };
const percent = (share: number | null, digits = 2): number | null => (share === null ? null : Number((share * 100).toFixed(digits)));

/** Below this, the list is of what Yahoo could see and not of what the fund holds: it finds 27% of a fund that owns its shares through Mauritius. */
const SEEN_SHARE = 0.9;
const MAX_COST_PCT = 5;
/** Yahoo writes "Communication Services" as communication_services here and "Real Estate" as realestate. */
const letters = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, "");
const SECTOR_SLUGS = new Map(WORLD_SECTORS.map((s) => [letters(s.yahoo), s.slug as string]));

/** Null when the answer is not about a fund. */
export function parseFund(json: unknown): Fund | null {
  const result = list(object(object(json).quoteSummary).result)[0];
  if (!result) return null;
  const profile = object(result.fundProfile);
  const held = object(result.topHoldings);
  const detail = object(result.summaryDetail);
  const cost = percent(positive(object(profile.feesExpensesInvestment).annualReportExpenseRatio), 4);
  const since = figure(object(result.defaultKeyStatistics).fundInceptionDate);
  const inShares = (figure(held.stockPosition) ?? 0) >= SEEN_SHARE;
  const earnings = positive(object(held.equityHoldings).priceToEarnings);
  const fund: Fund = {
    family: text(profile.family), category: text(profile.categoryName),
    cost: cost !== null && cost <= MAX_COST_PCT ? cost : null,
    assets: positive(detail.totalAssets), currency: text(detail.currency) ?? "USD",
    yield_pct: percent(positive(detail.yield)),
    since: since === null ? null : new Date(since * 1000).toISOString().slice(0, 10),
    // Sent upside down: earnings to price.
    pe: inShares && earnings !== null && earnings < 1 ? Number((1 / earnings).toFixed(1)) : null,
    holdings: !inShares ? [] : list(held.holdings).flatMap((h): Holding[] => {
      const [name, share] = [text(h.holdingName), positive(h.holdingPercent)];
      return name && share !== null ? [{ symbol: text(h.symbol), name, pct: percent(share)! }] : [];
    }).sort((a, b) => b.pct - a.pct),
    sectors: !inShares ? [] : list(held.sectorWeightings).flatMap((s) => Object.entries(s)).flatMap(([key, share]): [string, number][] => {
      const [slug, pct] = [SECTOR_SLUGS.get(letters(key)), percent(positive(share), 1)];
      return slug && pct ? [[slug, pct]] : [];
    }).sort((a, b) => b[1] - a[1]),
  };
  return fund.cost !== null || fund.assets !== null ? fund : null;
}
