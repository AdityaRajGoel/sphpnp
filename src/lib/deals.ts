import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { Deal } from "@/lib/market-data";

/**
 * /bulk-block-deals: NSE's bulk, block and short-selling disclosures from
 * deal_history (~15k rows and growing). Every read is filtered and paged on
 * the server: PostgREST answers at most 1,000 rows and says nothing when it
 * truncates.
 */

export type RangePreset = "1w" | "1m" | "3m";
export type KindFilter = "all" | Deal["kind"];
export type SideFilter = "all" | "buy" | "sell";
export type SortKey = "date" | "symbol" | "client" | "quantity" | "price" | "value";
export type SortDir = "asc" | "desc";
export type DealFilters = { range: RangePreset; kind: KindFilter; side: SideFilter; q: string; sort: SortKey; dir: SortDir };

export const RANGES: { id: RangePreset; label: string }[] = [
  { id: "1w", label: "1 week" },
  { id: "1m", label: "1 month" },
  { id: "3m", label: "3 months" },
];
export const KINDS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "bulk", label: "Bulk" },
  { id: "block", label: "Block" },
  { id: "short", label: "Short selling" },
];
export const SIDES: { id: SideFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "buy", label: "Buy" },
  { id: "sell", label: "Sell" },
];
export const KIND_LABEL: Record<Deal["kind"], string> = { bulk: "Bulk", block: "Block", short: "Short sale" };

export const DEFAULT_FILTERS: DealFilters = { range: "1m", kind: "all", side: "all", q: "", sort: "date", dir: "desc" };
export const PAGE_SIZE = 100;
const MAX_SEARCH = 60;
const CRORE = 1e7;
const SORT_KEYS: SortKey[] = ["date", "symbol", "client", "quantity", "price", "value"];
const DEAL_COLUMNS = "deal_key,trade_date,kind,symbol,company,client,side,quantity,price";

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** Filters from the URL; anything unknown falls back to the default. */
export function parseDealFilters(params: URLSearchParams): DealFilters {
  const d = DEFAULT_FILTERS;
  return {
    range: pick(params.get("range"), RANGES.map((r) => r.id), d.range),
    kind: pick(params.get("kind"), KINDS.map((k) => k.id), d.kind),
    side: pick(params.get("side"), SIDES.map((s) => s.id), d.side),
    q: (params.get("q") ?? "").slice(0, MAX_SEARCH),
    sort: pick(params.get("sort"), SORT_KEYS, d.sort),
    dir: pick(params.get("dir"), ["asc", "desc"] as const, d.dir),
  };
}

/** The URL for a set of filters: only what differs from the defaults, so the plain page stays /bulk-block-deals. */
export function filtersToParams(f: DealFilters): URLSearchParams {
  const p = new URLSearchParams();
  (Object.keys(DEFAULT_FILTERS) as (keyof DealFilters)[]).forEach((k) => {
    const v = k === "q" ? f.q.trim() : f[k];
    if (v && v !== DEFAULT_FILTERS[k]) p.set(k, v);
  });
  return p;
}

/** First IST trading date a preset covers, from today's IST date (YYYY-MM-DD). Months clamp: 31 Mar less one month is 28/29 Feb. */
export function rangeStart(preset: RangePreset, today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  if (preset === "1w") return new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10);
  const back = preset === "1m" ? 1 : 3;
  const lastDay = new Date(Date.UTC(y, m - back, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - back, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Quantity × price in ₹ crore; null for short-sale rows, which NSE publishes without a price. */
export function dealValueCr(d: Pick<Deal, "quantity" | "price">): number | null {
  return d.quantity === null || d.price === null ? null : (d.quantity * d.price) / CRORE;
}

/**
 * The search box as one PostgREST or=() filter over symbol, company and client.
 * LIKE wildcards in the input are escaped so "_" and "%" match themselves, the
 * value is double-quoted (escaping quotes and backslashes) so commas and
 * brackets cannot break out of the list, and spaces become "%" so "dharmavati
 * bhutada" still finds NSE's "DHARMAVATI  BHUTADA". PostgREST reads "*" as "%"
 * and offers no escape for it, so it is dropped.
 */
export function searchFilter(term: string): string | null {
  const words = term.replace(/\*/g, " ").trim().slice(0, MAX_SEARCH).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const like = `%${words.map((w) => w.replace(/[\\%_]/g, "\\$&")).join("%")}%`;
  const quoted = `"${like.replace(/["\\]/g, "\\$&")}"`;
  return ["symbol", "company", "client"].map((c) => `${c}.ilike.${quoted}`).join(",");
}

/** NSE lists a large block deal as a bulk deal too. deals_once has it once, as the block deal; one kind alone is NSE's whole list. */
const table = (kind: DealFilters["kind"]) => supabase.from((kind === "all" ? "deals_once" : "deal_history") as never) as ReturnType<typeof supabase.from>;

/** Range, kind, side and search applied on the server. */
function filtered(f: DealFilters, today: string, count?: "exact") {
  let query = table(f.kind).select(DEAL_COLUMNS, count ? { count } : undefined).gte("trade_date", rangeStart(f.range, today));
  if (f.kind !== "all") query = query.eq("kind", f.kind);
  if (f.side !== "all") query = query.eq("side", f.side);
  const search = searchFilter(f.q);
  if (search) query = query.or(search);
  return query;
}

const SORT_COLUMN: Record<Exclude<SortKey, "value">, string> = { date: "trade_date", symbol: "symbol", client: "client", quantity: "quantity", price: "price" };

/**
 * One page of the table, ordered on the server, with the total that matches.
 * Value is quantity × price, which PostgREST cannot order by: a "value" sort
 * reads fetchPricedDeals instead (see the page).
 */
export async function fetchDealsPage(f: DealFilters, today: string, page: number): Promise<{ rows: Deal[]; total: number }> {
  const column = f.sort === "value" ? "trade_date" : SORT_COLUMN[f.sort];
  let query = filtered(f, today, "exact").order(column, { ascending: f.dir === "asc", nullsFirst: false });
  if (column !== "trade_date") query = query.order("trade_date", { ascending: false });
  // deal_key is unique, so pages never overlap or skip a row between requests.
  const { data, error, count } = await query.order("deal_key").range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as Deal[], total: count ?? 0 };
}

/**
 * Every bulk and block deal matching the filters: the ones with a client and
 * a price. Feeds the investor ranking, the summary and the value sort. Short
 * sales are left out, having neither.
 */
export async function fetchPricedDeals(f: Pick<DealFilters, "range" | "kind" | "side" | "q">, today: string): Promise<Deal[]> {
  if (f.kind === "short") return [];
  const base = { ...DEFAULT_FILTERS, ...f };
  return allPages<Deal>((from, to) => {
    const query = filtered(base, today);
    return (base.kind === "all" ? query.in("kind", ["bulk", "block"]) : query)
      .order("trade_date", { ascending: false })
      .order("deal_key")
      .range(from, to) as unknown as PromiseLike<{ data: Deal[] | null; error: { message: string } | null }>;
  });
}

/** By value, largest first (or smallest), ties newest first. Returns a new array. */
export function sortByValue(rows: Deal[], dir: SortDir): Deal[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * ((dealValueCr(a) ?? 0) - (dealValueCr(b) ?? 0)) || b.trade_date.localeCompare(a.trade_date));
}

export type InvestorActivity = { client: string; boughtCr: number; soldCr: number; netCr: number; grossCr: number; deals: number; stocks: number };

/** NSE writes names in capitals with stray double spaces; one key per spelling. */
export const clientKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Clients ranked by gross deal value (bought + sold) in the rows given, with
 * their net. Rows without a client, side or price are skipped.
 * ponytail: exact-name grouping; "X MUTUAL FUND" and "X MUTUAL FUND A/C Y" stay
 * separate until an alias table exists.
 */
export function aggregateInvestors(rows: Deal[], top = 10): InvestorActivity[] {
  // A local accumulator; the input rows are never touched.
  const byClient = new Map<string, { bought: number; sold: number; deals: number; symbols: Set<string> }>();
  for (const d of rows) {
    const value = dealValueCr(d);
    if (!d.client || !d.side || value === null) continue;
    const key = clientKey(d.client);
    const acc = byClient.get(key) ?? { bought: 0, sold: 0, deals: 0, symbols: new Set<string>() };
    if (d.side === "buy") acc.bought += value;
    else acc.sold += value;
    acc.deals += 1;
    acc.symbols.add(d.symbol);
    byClient.set(key, acc);
  }
  return [...byClient.entries()]
    .map(([client, a]) => ({ client, boughtCr: a.bought, soldCr: a.sold, netCr: a.bought - a.sold, grossCr: a.bought + a.sold, deals: a.deals, stocks: a.symbols.size }))
    .sort((a, b) => b.grossCr - a.grossCr)
    .slice(0, top);
}

export type DealsSummary = { boughtCr: number; soldCr: number; latestBulk: Deal | null; latestBlock: Deal | null };

/**
 * For the sentence over the table: value bought and sold, kept apart because a
 * deal between two disclosed clients appears once for each side, and the latest
 * bulk and block deal (the largest on its day).
 */
export function summariseDeals(rows: Deal[]): DealsSummary {
  const latest = (kind: Deal["kind"]) =>
    rows
      .filter((d) => d.kind === kind && dealValueCr(d) !== null)
      .reduce<Deal | null>((best, d) => {
        if (!best || d.trade_date > best.trade_date) return d;
        return d.trade_date === best.trade_date && dealValueCr(d)! > dealValueCr(best)! ? d : best;
      }, null);
  const total = (side: Deal["side"]) => rows.reduce((sum, d) => sum + (d.side === side ? dealValueCr(d) ?? 0 : 0), 0);
  return { boughtCr: total("buy"), soldCr: total("sell"), latestBulk: latest("bulk"), latestBlock: latest("block") };
}

export const CSV_HEADERS = ["Date", "Symbol", "Company", "Client", "Type", "Side", "Quantity", "Price (Rs)", "Value (Rs crore)"];

export function csvRows(rows: Deal[]): (string | number | null)[][] {
  return rows.map((d) => {
    const value = dealValueCr(d);
    return [d.trade_date, d.symbol, d.company, d.client, KIND_LABEL[d.kind], d.side, d.quantity, d.price, value === null ? null : Number(value.toFixed(2))];
  });
}
