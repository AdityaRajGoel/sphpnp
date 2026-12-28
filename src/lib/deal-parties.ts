import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { dealValueCr } from "@/lib/deals";
import { MAX_TITLE, cutAtWord, pageTitle } from "@/lib/seo-title";
import type { Deal } from "@/lib/market-data";

/**
 * Investor (deal party) pages. NSE writes one client several ways ("SETU SECURITIES PVT LTD",
 * "Setu Securities Private Limited."), so deals group on a normalised key. The SQL twin is
 * deal_party_key in supabase/migrations/20261212180000_deal_parties.sql.
 */

const WORD_FORMS: Record<string, string> = { PVT: "PRIVATE", LTD: "LIMITED" };

/** Uppercase; drop . ' and curly apostrophes; other punctuation becomes a space; spaces collapse; PVT/LTD spelled out. "" when nothing is left. */
export function normalizePartyName(name: string | null | undefined): string {
  return (name ?? "")
    .toUpperCase()
    .replace(/[.'’]/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => WORD_FORMS[w] ?? w)
    .join(" ");
}

/** URL slug of a party: its key, lowercased, hyphens for spaces. Reversible: slugToKey. */
export const partySlug = (name: string): string => normalizePartyName(name).toLowerCase().replace(/ /g, "-");
export const slugToKey = (slug: string): string => normalizePartyName(slug.replace(/-/g, " "));
export const partyPath = (name: string): string => `/bulk-block-deals/investor/${partySlug(name)}`;

export type PartyDeal = Deal & { party_key: string };
export type PartyWindow = "30d" | "90d" | "all";
export const PARTY_WINDOWS: { id: PartyWindow; label: string; days: number | null }[] = [
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "all", label: "All time", days: null },
];
export type PartyLeader = {
  party_key: string; display_name: string; slug: string; deals: number; stocks: number;
  buy_value: number; sell_value: number; net_value: number; gross_value: number; last_date: string;
};

const CRORE = 1e7;
const LEADER_LIMIT = 100;
const COLUMNS = "party_key,deal_key,trade_date,kind,symbol,company,client,side,quantity,price";
const sourceOf = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** Every bulk and block deal of one party, newest first. Paged: a busy firm has more than PostgREST's 1,000-row cap. */
export function fetchPartyDeals(slug: string): Promise<PartyDeal[]> {
  const key = slugToKey(slug);
  if (!key) return Promise.resolve([]);
  return allPages<PartyDeal>((from, to) =>
    sourceOf("deal_party_deals").select(COLUMNS).eq("party_key", key).order("trade_date", { ascending: false }).order("deal_key").range(from, to) as unknown as PromiseLike<{ data: PartyDeal[] | null; error: { message: string } | null }>,
  );
}

/** The leaderboard by value traded in a window, optionally narrowed by a name search. */
export async function fetchPartyLeaders(days: number | null, query: string): Promise<PartyLeader[]> {
  const { data, error } = await (supabase.rpc as unknown as (fn: string, args: object) => PromiseLike<{ data: PartyLeader[] | null; error: { message: string } | null }>)(
    "deal_party_leaders", { p_days: days, p_query: query.trim().slice(0, 60) || null, p_limit: LEADER_LIMIT },
  );
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, buy_value: Number(r.buy_value), sell_value: Number(r.sell_value), net_value: Number(r.net_value), gross_value: Number(r.gross_value) }));
}

export type PartySummary = { deals: number; stocks: number; boughtCr: number; soldCr: number; netCr: number; firstDate: string | null; lastDate: string | null; variants: string[] };

/** Whole-party totals; value is quantity x price, in rupees crore. */
export function summariseParty(deals: PartyDeal[]): PartySummary {
  let boughtCr = 0; let soldCr = 0;
  const variantCount = new Map<string, number>();
  for (const d of deals) {
    const v = dealValueCr(d) ?? 0;
    if (d.side === "buy") boughtCr += v; else if (d.side === "sell") soldCr += v;
    if (d.client) variantCount.set(d.client, (variantCount.get(d.client) ?? 0) + 1);
  }
  const dates = deals.map((d) => d.trade_date).sort();
  return {
    deals: deals.length, stocks: new Set(deals.map((d) => d.symbol)).size, boughtCr, soldCr, netCr: boughtCr - soldCr,
    firstDate: dates[0] ?? null, lastDate: dates.at(-1) ?? null,
    variants: [...variantCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n),
  };
}

export type StockRow = { symbol: string; company: string | null; deals: number; boughtQty: number; boughtCr: number; soldQty: number; soldCr: number; netCr: number; firstDate: string; lastDate: string };

/** One row per stock the party traded, biggest turnover first. */
export function perStock(deals: PartyDeal[]): StockRow[] {
  const by = new Map<string, StockRow>();
  for (const d of deals) {
    const row = by.get(d.symbol) ?? { symbol: d.symbol, company: d.company, deals: 0, boughtQty: 0, boughtCr: 0, soldQty: 0, soldCr: 0, netCr: 0, firstDate: d.trade_date, lastDate: d.trade_date };
    const v = dealValueCr(d) ?? 0; const q = d.quantity ?? 0;
    if (d.side === "buy") { row.boughtQty += q; row.boughtCr += v; } else if (d.side === "sell") { row.soldQty += q; row.soldCr += v; }
    row.deals += 1; row.netCr = row.boughtCr - row.soldCr;
    if (d.trade_date < row.firstDate) row.firstDate = d.trade_date;
    if (d.trade_date > row.lastDate) row.lastDate = d.trade_date;
    by.set(d.symbol, row);
  }
  return [...by.values()].sort((a, b) => b.boughtCr + b.soldCr - (a.boughtCr + a.soldCr) || a.symbol.localeCompare(b.symbol));
}

export type MonthRow = { month: string; boughtCr: number; soldCr: number };

/** Value bought and sold per calendar month (YYYY-MM), oldest first. */
export function perMonth(deals: PartyDeal[]): MonthRow[] {
  const by = new Map<string, MonthRow>();
  for (const d of deals) {
    const month = d.trade_date.slice(0, 7);
    const row = by.get(month) ?? { month, boughtCr: 0, soldCr: 0 };
    const v = dealValueCr(d) ?? 0;
    if (d.side === "buy") row.boughtCr += v; else if (d.side === "sell") row.soldCr += v;
    by.set(month, row);
  }
  return [...by.values()].sort((a, b) => a.month.localeCompare(b.month));
}

const fixed = (v: number, digits = 2) => v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** ₹ crore with Indian grouping: 1234.5 -> "1,234.50". */
export const croreText = (cr: number) => fixed(cr);
/** Rupees (not crore) as crore text, for the DB's rupee sums. */
export const rupeesAsCrore = (rupees: number) => fixed(rupees / CRORE);

const SHORT_TAIL = ": Bulk Deals";
const DESCRIPTION_NAME_MAX = 32;

const trimTo = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`);

/** "<Name>: Bulk and Block Deals | Rajat Finance" within what search results show: the brand goes first, then "and Block", then the end of the name. */
export const partyTitle = (name: string): string =>
  [pageTitle(`${name}: Bulk and Block Deals`), `${name}${SHORT_TAIL}`].find((t) => t.length <= MAX_TITLE) ?? `${cutAtWord(name, MAX_TITLE - SHORT_TAIL.length)}${SHORT_TAIL}`;

/** A 110-160 character meta description; the name is trimmed, and figures are left out so it is right before the data loads. */
export const partyDescription = (name: string): string =>
  `${trimTo(name, DESCRIPTION_NAME_MAX)} bulk and block deals on NSE and BSE: stocks traded, quantity, price and value in ₹ crore, a monthly chart and CSV download.`;
