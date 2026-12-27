/** Every sizeable listed company outside India, as sync-world stores it: what the screener, movers, sectors, results and lists under /global-markets read. */
import { supabase } from "@/integrations/supabase/client";
import { MARKETS, WORLD_HREF, instrumentOf, marketBySlug, marketHref, type Instrument, type MarketRow } from "@/lib/market-pages";
import { istToday } from "@/lib/market-data";
import { addDays } from "@/lib/results-calendar";
import { allPages } from "../../supabase/functions/_shared/paging";
import { MAJOR_UNIT } from "../../supabase/functions/_shared/world-markets";
import { STOCK_SOURCES, WORLD_SECTORS, type StockRow, type WorldSector } from "../../supabase/functions/_shared/world-stocks";

export { WORLD_SECTORS };
export type { WorldSector };
export type WorldStock = StockRow;

/** What the tables show. Named, so that a static page does not carry forty columns a row. */
export const LIST_COLUMNS = "symbol,market,slug,name,sector,currency,price,price_inr,day,year,off_high,off_low,cap_usd,cap_inr,turnover_usd,volume_ratio,pe,pb,dividend_yield,roe,margin,debt_equity,revenue_growth,next_results,results_estimated,as_of";
export type ListedStock = Pick<WorldStock, "symbol" | "market" | "slug" | "name" | "sector" | "currency" | "price" | "price_inr" | "day" | "year" | "off_high" | "off_low" | "cap_usd" | "cap_inr" | "turnover_usd" | "volume_ratio" | "pe" | "pb" | "dividend_yield" | "roe" | "margin" | "debt_equity" | "revenue_growth" | "next_results" | "results_estimated" | "as_of">;

const table = () => supabase.from("world_stocks" as never);
export const stockHref = (s: Pick<WorldStock, "market" | "slug">): string => `${marketHref(s.market)}/${s.slug}`;
export const sectorName = (slug: string): string => WORLD_SECTORS.find((s) => s.slug === slug)?.name ?? slug;
export const sectorHref = (slug: string): string => `${WORLD_HREF}/sectors/${slug}`;
/** Countries, which have shares to list; crypto, currencies, commodities and bonds do not. */
export const COUNTRY_MARKETS = MARKETS.filter((m) => m.type === "country");
/** Whether a market's whole list of companies is collected. The UAE and the Europe page have hand-picked ones only. */
export const hasStocks = (slug: string): boolean => Object.hasOwn(STOCK_SOURCES, slug);
/** The countries the screener covers, by name. */
export const STOCK_MARKETS_LISTED = COUNTRY_MARKETS.filter((m) => hasStocks(m.slug)).sort((a, b) => a.label.localeCompare(b.label));
export const marketLabel = (slug: string): string => marketBySlug(slug)?.label ?? slug;

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export type NumberColumn = "cap_usd" | "price_inr" | "day" | "year" | "off_high" | "off_low" | "turnover_usd" | "volume_ratio" | "pe" | "pb" | "dividend_yield" | "roe" | "margin" | "debt_equity" | "revenue_growth";
export type Limit = { column: NumberColumn; min?: number; max?: number };
export type StockQuery = {
  market?: string;
  sector?: string;
  /** Part of a name or ticker. */
  search?: string;
  limits?: Limit[];
  sort: NumberColumn;
  ascending?: boolean;
  from?: number;
  count: number;
  /** Also how many match in all. */
  total?: boolean;
};

/** Letters, digits and the marks names use. The rest would be read as PostgREST syntax or a wildcard. */
const searchable = (text: string): string => text.replace(/[^\p{L}\p{N} .&'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

/** A market shut for longer than this has no "last session" to rank beside the others'. */
const RECENT_DAYS = 5;
/** Asking for rows past the last one. */
const PAST_THE_END = "PGRST103";

/** One page of companies. Without a market each company counts once, at home. */
export async function listStocks(q: StockQuery): Promise<{ rows: ListedStock[]; total: number | null }> {
  let query = table().select(LIST_COLUMNS, q.total ? { count: "exact" } : undefined);
  query = q.market ? query.eq("market", q.market) : query.eq("home", true);
  if (q.sector) query = query.eq("sector", q.sector);
  const search = searchable(q.search ?? "");
  if (search) query = query.or(`name.ilike."%${search}%",symbol.ilike."${search}%"`);
  for (const { column, min, max } of q.limits ?? []) {
    if (min !== undefined) query = query.gte(column, min);
    if (max !== undefined) query = query.lte(column, max);
  }
  if (!q.market && (q.sort === "day" || q.sort === "volume_ratio")) query = query.gte("as_of", addDays(istToday(), -RECENT_DAYS));
  const from = q.from ?? 0;
  const { data, error, count } = await query
    .not(q.sort, "is", null)
    .order(q.sort, { ascending: q.ascending ?? false })
    .order("symbol")
    .range(from, from + q.count - 1);
  if (error?.code === PAST_THE_END) return { rows: [], total: 0 };
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as ListedStock[], total: count };
}

export async function stocksBySymbol(symbols: string[]): Promise<ListedStock[]> {
  if (symbols.length === 0) return [];
  const { data, error } = await table().select(LIST_COLUMNS).in("symbol", symbols);
  if (error) throw new Error(error.message);
  const found = new Map(((data ?? []) as ListedStock[]).map((r) => [r.symbol, r]));
  return symbols.flatMap((s) => found.get(s) ?? []);
}

/** The company at an address, for the ones the catalog does not name. */
export async function stockAt(market: string, slug: string): Promise<WorldStock | null> {
  const { data, error } = await table().select("*").eq("market", market).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data as WorldStock | null;
}
export async function stockOf(symbol: string): Promise<WorldStock | null> {
  const { data, error } = await table().select("*").eq("symbol", symbol).maybeSingle();
  if (error) throw new Error(error.message);
  return data as WorldStock | null;
}

const PEERS_EACH_SIDE = 4;
/** The company with the next larger and next smaller ones of its sector, largest first. */
export async function nearestStocks(stock: WorldStock): Promise<ListedStock[]> {
  const side = async (larger: boolean): Promise<ListedStock[]> => {
    const base = table().select(LIST_COLUMNS).eq("sector", stock.sector).eq("home", true).neq("symbol", stock.symbol);
    const { data, error } = await (larger ? base.gte("cap_usd", stock.cap_usd) : base.lt("cap_usd", stock.cap_usd)).order("cap_usd", { ascending: larger }).limit(2 * PEERS_EACH_SIDE);
    if (error) throw new Error(error.message);
    // The same company's listing elsewhere is not a peer.
    return ((data ?? []) as ListedStock[]).filter((s) => s.name !== stock.name);
  };
  const [larger, smaller] = await Promise.all([side(true), side(false)]);
  // The largest of its sector has nobody above it, so the other side makes up the number.
  const [up, down] = [Math.max(PEERS_EACH_SIDE, 2 * PEERS_EACH_SIDE - smaller.length), Math.max(PEERS_EACH_SIDE, 2 * PEERS_EACH_SIDE - larger.length)];
  return [...larger.slice(0, up), stock, ...smaller.slice(0, down)].sort((a, b) => b.cap_usd - a.cap_usd);
}

/** Who reports between two days, the largest first within each day. */
export async function resultsBetween(from: string, to: string, market?: string): Promise<ListedStock[]> {
  // The last week of July has more than the 1,000 rows one answer holds.
  const rows = await allPages<ListedStock>((first, last) => {
    const scoped = market ? table().select(LIST_COLUMNS).eq("market", market) : table().select(LIST_COLUMNS).eq("home", true);
    return scoped.gte("next_results", from).lte("next_results", to).order("symbol").range(first, last) as unknown as PromiseLike<{ data: ListedStock[] | null; error: { message: string } | null }>;
  });
  return rows.sort((a, b) => a.next_results!.localeCompare(b.next_results!) || b.cap_usd - a.cap_usd);
}

/** The first day between two on which any company reports. */
export async function firstResultsDay(from: string, to: string, market?: string): Promise<string | null> {
  const scoped = market ? table().select("next_results").eq("market", market) : table().select("next_results").eq("home", true);
  const { data, error } = await scoped.gte("next_results", from).lte("next_results", to).order("next_results").limit(1);
  if (error) throw new Error(error.message);
  return (data as { next_results: string }[] | null)?.[0]?.next_results ?? null;
}

export type Breadth = {
  companies: number; rose: number; fell: number; cap_usd: number;
  day: number | null; year_median: number | null; pe_median: number | null; yield_median: number | null; as_of: string;
};
/** A market's line, or one of its sectors'. */
export type MarketBreadth = Breadth & { market: string; sector: string | null; up_year: number; with_year: number };
export type SectorBreadth = Breadth & { sector: string };

/** One line for every market, largest first. */
export async function marketBreadths(): Promise<MarketBreadth[]> {
  const { data, error } = await supabase.from("world_breadth" as never).select("*").is("sector", null).order("cap_usd", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MarketBreadth[];
}
/** A market's own line and one for each of its sectors, or one sector's line in every market. */
export async function breadthOf(by: { market: string } | { sector: string }): Promise<MarketBreadth[]> {
  const [column, value] = "market" in by ? ["market", by.market] : ["sector", by.sector];
  const { data, error } = await supabase.from("world_breadth" as never).select("*").eq(column, value).order("cap_usd", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MarketBreadth[];
}
export async function sectorBreadths(): Promise<SectorBreadth[]> {
  const { data, error } = await supabase.from("world_sector_breadth" as never).select("*").order("cap_usd", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SectorBreadth[];
}

/** A listed company as the instrument its page is built from: the catalog's own entry where it has one. */
export function instrumentFor(stock: WorldStock): Instrument | null {
  const market = marketBySlug(stock.market);
  return instrumentOf(stock.symbol) ?? (market ? { item: { symbol: stock.symbol, name: stock.name }, market, slug: stock.slug } : null);
}

/** London, Johannesburg and Tel Aviv quote in hundredths, and the chart of such a share comes in them. */
const HUNDREDTHS: [suffix: string, unit: string][] = [[".L", "GBp"], [".JO", "ZAc"], [".TA", "ILA"]];
/** The day's prices as a page row, for a company whose long history has not been read yet. */
export function rowOf(s: WorldStock): MarketRow {
  const unit = HUNDREDTHS.find(([suffix, u]) => s.symbol.endsWith(suffix) && MAJOR_UNIT[u] === s.currency)?.[1];
  const quoted = (v: number | null) => (v === null ? null : unit ? v * 100 : v);
  return {
    symbol: s.symbol, name: s.name, kind: "price", unit: null, last: quoted(s.price)!, currency: unit ?? s.currency, as_of: s.as_of,
    high52: quoted(s.high52), low52: quoted(s.low52), spark: [], history: true, day: s.day, week: null, month: null, quarter: null, year: s.year, inr: null,
  };
}

// ---------------------------------------------------------------------------
// Movers and lists
// ---------------------------------------------------------------------------

export type StockColumn = "price" | "day" | "year" | "cap" | "pe" | "pb" | "yield" | "roe" | "margin" | "debt" | "growth" | "turnover" | "volume" | "high" | "low" | "results";
export type StockList = {
  slug: string;
  label: string;
  title: string;
  /** What is on the list and in what order, in full. */
  rule: string;
  query: Omit<StockQuery, "count" | "from" | "market" | "sector">;
  columns: StockColumn[];
};

const BILLION = 1e9;
/** Large and traded enough that the move is a market's and not one odd trade. */
const TRADED: Limit[] = [{ column: "turnover_usd", min: 2e6 }];
/** A one-day move past this is nearly always a split or a bad quote. */
const DAY_LIMIT = 60;

export const MOVERS: StockList[] = [
  { slug: "up", label: "Rises", title: "Biggest rises", rule: "Largest rise in the last session.", query: { limits: [...TRADED, { column: "day", min: 0.01, max: DAY_LIMIT }], sort: "day" }, columns: ["price", "day", "year", "cap", "volume"] },
  { slug: "down", label: "Falls", title: "Biggest falls", rule: "Largest fall in the last session.", query: { limits: [...TRADED, { column: "day", min: -DAY_LIMIT, max: -0.01 }], sort: "day", ascending: true }, columns: ["price", "day", "year", "cap", "volume"] },
  { slug: "traded", label: "Most traded", title: "Most traded", rule: "Average value traded a day over three months.", query: { sort: "turnover_usd" }, columns: ["price", "day", "turnover", "volume", "cap"] },
  { slug: "volume", label: "Unusual volume", title: "Unusual volume", rule: "Shares traded in the last session against the three-month average.", query: { limits: [...TRADED, { column: "volume_ratio", min: 1.5 }], sort: "volume_ratio" }, columns: ["price", "day", "volume", "turnover", "cap"] },
  { slug: "highs", label: "Near a year's high", title: "Nearest their 52-week high", rule: "Within 2% of the highest price in a year, largest companies first.", query: { limits: [...TRADED, { column: "off_high", min: -2 }], sort: "cap_usd" }, columns: ["price", "day", "high", "year", "cap"] },
  { slug: "lows", label: "Near a year's low", title: "Nearest their 52-week low", rule: "Within 2% of the lowest price in a year, largest companies first.", query: { limits: [...TRADED, { column: "off_low", max: 2 }], sort: "cap_usd" }, columns: ["price", "day", "low", "year", "cap"] },
];
export const moverOf = (slug: string | null | undefined): StockList => MOVERS.find((m) => m.slug === slug) ?? MOVERS[0];

const LARGE: Limit = { column: "cap_usd", min: 10 * BILLION };
export const LISTS: StockList[] = [
  { slug: "largest-companies", label: "Largest companies", title: "The world's largest companies", rule: "By market value in dollars. Each company counts once, on its home exchange.", query: { sort: "cap_usd" }, columns: ["cap", "price", "day", "year", "pe"] },
  { slug: "highest-dividend-yield", label: "Highest dividend yield", title: "Highest dividend yields among large companies", rule: "Dividends of the past year against the price, for companies worth over $10 billion. Yields above 15% are left out: they are mostly one-off payments. A high yield can also mean the price has fallen.", query: { limits: [LARGE, { column: "dividend_yield", min: 0.1, max: 15 }], sort: "dividend_yield" }, columns: ["yield", "price", "year", "pe", "cap"] },
  { slug: "best-year", label: "Largest one-year rise", title: "Large companies that rose most in a year", rule: "Change in price over 52 weeks in the share's own currency, for companies worth over $10 billion.", query: { limits: [LARGE, ...TRADED], sort: "year" }, columns: ["year", "price", "day", "pe", "cap"] },
  { slug: "worst-year", label: "Largest one-year fall", title: "Large companies that fell most in a year", rule: "Change in price over 52 weeks in the share's own currency, for companies worth over $10 billion.", query: { limits: [LARGE, ...TRADED], sort: "year", ascending: true }, columns: ["year", "price", "day", "pe", "cap"] },
  { slug: "lowest-pe", label: "Lowest P/E", title: "Lowest price to earnings among large companies", rule: "Price against the past twelve months' profit, lowest first, for companies worth over $10 billion that made a profit. A low figure can follow a one-off gain or an expected fall in profit.", query: { limits: [LARGE, ...TRADED, { column: "pe", min: 1 }], sort: "pe", ascending: true }, columns: ["pe", "pb", "yield", "year", "cap"] },
  { slug: "highest-return-on-equity", label: "Highest return on equity", title: "Highest return on equity among large companies", rule: "Net profit against shareholders' equity in the latest year, for companies worth over $10 billion. Figures above 100% are left out: they come from very small equity, often after buybacks.", query: { limits: [LARGE, { column: "roe", min: 1, max: 100 }], sort: "roe" }, columns: ["roe", "margin", "debt", "pe", "cap"] },
  { slug: "fastest-growing", label: "Fastest revenue growth", title: "Large companies growing revenue fastest", rule: "Revenue of the latest financial year against the year before, for companies worth over $10 billion. Growth above 300% is left out: it is mostly mergers and new companies.", query: { limits: [LARGE, { column: "revenue_growth", min: 1, max: 300 }], sort: "revenue_growth" }, columns: ["growth", "margin", "pe", "year", "cap"] },
  { slug: "low-debt", label: "Lowest debt", title: "Large companies with the least debt", rule: "Total debt against shareholders' equity in the latest year, lowest first, for companies worth over $50 billion. Banks and insurers are financed differently and should not be compared with the rest.", query: { limits: [{ column: "cap_usd", min: 50 * BILLION }, { column: "debt_equity", min: 0 }], sort: "debt_equity", ascending: true }, columns: ["debt", "roe", "margin", "pe", "cap"] },
];
export const listOf = (slug: string | undefined): StockList | null => LISTS.find((l) => l.slug === slug) ?? null;
export const listHref = (slug: string): string => `${WORLD_HREF}/lists/${slug}`;

// ---------------------------------------------------------------------------
// The screener's address: every choice is in it, so a screen can be shared
// ---------------------------------------------------------------------------

export type FilterField = { key: string; column: NumberColumn; label: string; unit: "%" | "$bn" | "×" | ""; hint: string };
export const FILTER_FIELDS: FilterField[] = [
  { key: "cap", column: "cap_usd", label: "Market value", unit: "$bn", hint: "In billions of dollars" },
  { key: "pe", column: "pe", label: "P/E", unit: "", hint: "Price against a share's profit of the past twelve months" },
  { key: "pb", column: "pb", label: "P/B", unit: "", hint: "Price against a share's net assets" },
  { key: "yield", column: "dividend_yield", label: "Dividend yield", unit: "%", hint: "Dividends of the past year against the price" },
  { key: "roe", column: "roe", label: "Return on equity", unit: "%", hint: "Net profit against shareholders' equity, latest year" },
  { key: "margin", column: "margin", label: "Net margin", unit: "%", hint: "Net profit against revenue, latest year" },
  { key: "growth", column: "revenue_growth", label: "Revenue growth", unit: "%", hint: "Latest year against the one before" },
  { key: "debt", column: "debt_equity", label: "Debt to equity", unit: "×", hint: "Total debt against shareholders' equity" },
  { key: "day", column: "day", label: "Day's change", unit: "%", hint: "In the last session" },
  { key: "year", column: "year", label: "Year's change", unit: "%", hint: "Over 52 weeks, in the share's own currency" },
  { key: "high", column: "off_high", label: "From 52-week high", unit: "%", hint: "0 is at the high, −20 is a fifth below it" },
  { key: "low", column: "off_low", label: "From 52-week low", unit: "%", hint: "0 is at the low, 20 is a fifth above it" },
];

export const PAGE_SIZE = 50;
export type Screen = { market: string; sector: string; search: string; limits: Record<string, { min?: number; max?: number }>; sort: NumberColumn; ascending: boolean; page: number };
export const EMPTY_SCREEN: Screen = { market: "", sector: "", search: "", limits: {}, sort: "cap_usd", ascending: false, page: 1 };

const numberIn = (text: string | null): number | undefined => {
  if (text === null || text.trim() === "") return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
};
const SORTS = new Set<string>(["price_inr", "turnover_usd", "volume_ratio", ...FILTER_FIELDS.map((f) => f.column)]);

export function readScreen(params: URLSearchParams): Screen {
  const limits = Object.fromEntries(FILTER_FIELDS.flatMap((f) => {
    const [min, max] = [numberIn(params.get(`${f.key}_min`)), numberIn(params.get(`${f.key}_max`))];
    return min === undefined && max === undefined ? [] : [[f.key, { ...(min !== undefined && { min }), ...(max !== undefined && { max }) }]];
  }));
  const [market, sector, sort] = [params.get("market") ?? "", params.get("sector") ?? "", params.get("sort") ?? ""];
  return {
    market: COUNTRY_MARKETS.some((m) => m.slug === market) ? market : "",
    sector: WORLD_SECTORS.some((s) => s.slug === sector) ? sector : "",
    search: params.get("q") ?? "",
    limits,
    sort: SORTS.has(sort) ? (sort as NumberColumn) : "cap_usd",
    ascending: params.get("order") === "asc",
    page: Math.max(1, Math.floor(numberIn(params.get("page")) ?? 1)),
  };
}

export function writeScreen(screen: Screen): URLSearchParams {
  const pairs: [string, string][] = [
    ["q", screen.search.trim()], ["market", screen.market], ["sector", screen.sector],
    ...FILTER_FIELDS.flatMap((f): [string, string][] => [[`${f.key}_min`, String(screen.limits[f.key]?.min ?? "")], [`${f.key}_max`, String(screen.limits[f.key]?.max ?? "")]]),
    ["sort", screen.sort === "cap_usd" ? "" : screen.sort], ["order", screen.ascending ? "asc" : ""], ["page", screen.page > 1 ? String(screen.page) : ""],
  ];
  return new URLSearchParams(pairs.filter(([, value]) => value !== ""));
}

export function screenQuery(screen: Screen): StockQuery {
  const limits = FILTER_FIELDS.flatMap((f): Limit[] => {
    const limit = screen.limits[f.key];
    const scale = f.unit === "$bn" ? BILLION : 1;
    return limit ? [{ column: f.column, ...(limit.min !== undefined && { min: limit.min * scale }), ...(limit.max !== undefined && { max: limit.max * scale }) }] : [];
  });
  return { market: screen.market || undefined, sector: screen.sector || undefined, search: screen.search, limits, sort: screen.sort, ascending: screen.ascending, from: (screen.page - 1) * PAGE_SIZE, count: PAGE_SIZE, total: true };
}

/** "P/E up to 15", "Dividend yield 3% or more": a chosen limit in words. */
export function limitText(field: FilterField, { min, max }: { min?: number; max?: number }): string {
  const show = (v: number) => (field.unit === "$bn" ? `$${v.toLocaleString("en-US")} billion` : `${String(v).replace("-", "−")}${field.unit}`);
  if (min !== undefined && max !== undefined) return `${field.label} ${show(min)} to ${show(max)}`;
  return min !== undefined ? `${field.label} ${show(min)} or more` : `${field.label} up to ${show(max!)}`;
}

/** Ready-made starts for the screener. Each says only what it filters on. */
export const PRESETS: { label: string; search: string }[] = [
  { label: "Over $100 billion", search: "cap_min=100" },
  { label: "Yield 4% or more", search: "cap_min=5&yield_min=4&yield_max=15&sort=dividend_yield" },
  { label: "P/E under 12", search: "cap_min=5&pe_min=1&pe_max=12&sort=pe&order=asc" },
  { label: "ROE over 20%, debt under 0.5×", search: "cap_min=5&roe_min=20&roe_max=100&debt_max=0.5&sort=roe" },
  { label: "Revenue up 20% or more", search: "cap_min=5&growth_min=20&growth_max=300&sort=revenue_growth" },
  { label: "Within 3% of a year's high", search: "cap_min=10&high_min=-3" },
];
