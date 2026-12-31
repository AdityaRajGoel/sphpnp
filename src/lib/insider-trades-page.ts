import { supabase } from "@/integrations/supabase/client";
import { insiderBoard, type InsiderNet } from "@/lib/insider-board";
import { searchTerm } from "@/lib/large-holders";
import { allPages } from "../../supabase/functions/_shared/paging";

/** Reads and rules for /insider-trades. The filed name of the person is never selected. */

export type Trade = {
  disclosure_id: string; symbol: string; category: string | null; transaction: string; mode: string | null; security: string | null;
  quantity: number | null; value: number | null; holding_after_pct: number | null; traded_from: string | null; traded_to: string | null;
  disclosed_at: string; xbrl_url: string | null;
};
export type PriceCheck = "ok" | "far" | "unchecked";
export type TradeRow = Trade & { company: string; check: PriceCheck | null };
export type Closes = ReadonlyMap<string, number>;
export type SideFilter = "all" | "bought" | "sold";
export type ModeFilter = "market" | "all";
export type KindFilter = "all" | "promoters" | "directors" | "staff" | "relatives" | "others";
export type Filters = { side: SideFilter; mode: ModeFilter; kind: KindFilter; company: string };

export const COLUMNS = "disclosure_id,symbol,category,transaction,mode,security,quantity,value,holding_after_pct,traded_from,traded_to,disclosed_at,xbrl_url";
export const PAGE_SIZE = 50;
/** A filed price per share further than this from the day's close is treated as a filing slip. */
export const PRICE_BAND = 0.4;
const TOP = 8;
const DAY = 86_400_000;
/** PostgREST repeats the query in a response header, and a long one makes our proxy answer 502. */
const FILTER_CHARS = 1500;
const SYMBOLS_PER_CLAUSE = 40;
const LOOK_BACK_DAYS = 7;

const KINDS: Record<string, string> = {
  "Promoter": "Promoter", "Promoters": "Promoter", "Promoter Group": "Promoter group", "Promoter and Director": "Promoter and director",
  "Director": "Director", "KMP": "Senior manager", "Key Managerial Personnel": "Senior manager",
  "Designated Person": "Insider named by the company", "Employee": "Employee", "Employees/Designated Employees": "Employee",
  "Immediate relative": "Immediate relative", "Immediate Relative": "Immediate relative", "Promoter Immediate Relative": "Relative of a promoter",
  "Directors Immediate Relative": "Relative of a director", "Employees Immediate Relative": "Relative of an employee",
  "Connected Person": "Connected person", "Trust": "Trust", "Other": "Other",
};
export const kindLabel = (category: string | null): string => KINDS[category ?? ""] ?? "Not stated";

const GROUPS: Record<Exclude<KindFilter, "all">, string[]> = {
  promoters: ["Promoter", "Promoters", "Promoter Group", "Promoter and Director"],
  directors: ["Director", "Promoter and Director", "KMP", "Key Managerial Personnel"],
  staff: ["Designated Person", "Employee", "Employees/Designated Employees"],
  relatives: ["Immediate relative", "Immediate Relative", "Promoter Immediate Relative", "Directors Immediate Relative", "Employees Immediate Relative"],
  others: ["Trust", "Connected Person", "Other"],
};

export const isMarket = (t: Pick<Trade, "mode" | "transaction">): boolean =>
  /^market/i.test(t.mode ?? "") && (t.transaction === "buy" || t.transaction === "sell");
const isEquity = (t: Pick<Trade, "security">) => /^equity/i.test(t.security ?? "");

/** The calendar day in India of a moment. */
export const istDay = (iso: string): string => new Date(Date.parse(iso) + 19_800_000).toISOString().slice(0, 10);
export const tradeDay = (t: Pick<Trade, "traded_to" | "disclosed_at">): string => t.traded_to ?? istDay(t.disclosed_at);
const daysBefore = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * DAY).toISOString().slice(0, 10);
export const windowStart = (today: string, days: number): string => daysBefore(today, days - 1);

/**
 * The same trade sent again in another filing counts once: the first filing seen
 * is kept. Equal lines inside one filing may be different people, so they stay.
 */
export function dedupe<T extends Trade>(list: readonly T[]): T[] {
  const filing = new Map<string, string>();
  return list.filter((t) => {
    const key = [t.symbol, t.category, t.transaction, t.mode, t.security, t.quantity, t.value, t.traded_from, t.traded_to, t.holding_after_pct].join("|");
    const source = t.xbrl_url ?? t.disclosed_at;
    const first = filing.get(key);
    if (first === undefined) filing.set(key, source);
    return first === undefined || first === source;
  });
}

export function priceCheck(t: Trade, closes: Closes): PriceCheck {
  const close = closes.get(`${t.symbol}|${tradeDay(t)}`);
  if (!close || !t.value || !t.quantity) return "unchecked";
  return Math.abs(t.value / t.quantity / close - 1) > PRICE_BAND ? "far" : "ok";
}

export type Summary = {
  buying: InsiderNet[]; selling: InsiderNet[]; companiesBought: number; companiesSold: number;
  netBought: number; netSold: number; leftOut: number;
};

/** Net market buying and selling of equity shares per company, over trades dated from `from` to `to`. */
export function summarize(trades: readonly Trade[], closes: Closes, from: string, to: string): Summary {
  const inWindow = dedupe(trades).filter((t) => isMarket(t) && isEquity(t) && tradeDay(t) >= from && tradeDay(t) <= to);
  const good = inWindow.filter((t) => priceCheck(t, closes) === "ok");
  const all = insiderBoard(good, Number.POSITIVE_INFINITY);
  const total = (rows: InsiderNet[]) => rows.reduce((sum, r) => sum + Math.abs(r.net), 0);
  return {
    buying: all.buying.slice(0, TOP), selling: all.selling.slice(0, TOP),
    companiesBought: all.buying.length, companiesSold: all.selling.length,
    netBought: total(all.buying), netSold: total(all.selling), leftOut: inWindow.length - good.length,
  };
}

const fixed = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const money = (rupees: number): string => {
  if (rupees >= 1e7) return `₹${fixed(rupees / 1e7)} crore`;
  if (rupees >= 1e5) return `₹${fixed(rupees / 1e5)} lakh`;
  return `₹${fixed(rupees)}`;
};

type Answer<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
async function read<T>(query: unknown): Promise<T[]> {
  const { data, error } = await (query as Answer<T>);
  if (error) throw new Error(error.message);
  return data ?? [];
}

type Close = { symbol: string; trade_date: string; close: number };
const closeQuery = (filter: string) => table("eq_eod").select("symbol,trade_date,close").eq("exchange", "NSE")
  .in("series", ["EQ", "BE", "BZ", "SM", "ST"]).or(filter).order("symbol").order("trade_date").order("series");

/** `symbol|day` pairs as `or` filters: one clause a day, packed into requests of a safe length. */
export function closeFilters(pairs: readonly string[], dates: (day: string) => string): string[] {
  const days = new Map<string, string[]>();
  for (const pair of pairs) {
    const [symbol, day] = pair.split("|");
    days.set(day, [...(days.get(day) ?? []), `"${symbol}"`]);
  }
  const clauses = [...days].flatMap(([day, symbols]) => Array.from({ length: Math.ceil(symbols.length / SYMBOLS_PER_CLAUSE) }, (_, i) =>
    `and(${dates(day)},symbol.in.(${symbols.slice(i * SYMBOLS_PER_CLAUSE, (i + 1) * SYMBOLS_PER_CLAUSE).join(",")}))`));
  return clauses.reduce<string[]>((out, clause) => {
    const last = out.at(-1);
    return last && last.length + clause.length < FILTER_CHARS ? [...out.slice(0, -1), `${last},${clause}`] : [...out, clause];
  }, []);
}

async function readCloses(filters: readonly string[]): Promise<Close[]> {
  const found = await Promise.all(filters.map((or) => allPages<Close>((from, to) => closeQuery(or).range(from, to) as unknown as Answer<Close>)));
  return found.flat();
}

/** NSE's close for each market trade's day, or the last one in the week before when that day had no trading. */
export async function loadCloses(trades: readonly Trade[]): Promise<Closes> {
  const pairs = [...new Set(trades.filter(isMarket).map((t) => `${t.symbol}|${tradeDay(t)}`))];
  const exact = await readCloses(closeFilters(pairs, (d) => `trade_date.eq.${d}`));
  const closes = new Map(exact.map((c) => [`${c.symbol}|${c.trade_date}`, c.close]));
  const missing = pairs.filter((p) => !closes.has(p));
  if (missing.length === 0) return closes;
  const near = await readCloses(closeFilters(missing, (d) => `trade_date.lte.${d},trade_date.gte.${daysBefore(d, LOOK_BACK_DAYS)}`));
  const earlier = missing.flatMap((p) => {
    const [symbol, day] = p.split("|");
    const last = near.filter((c) => c.symbol === symbol && c.trade_date <= day && c.trade_date >= daysBefore(day, LOOK_BACK_DAYS)).at(-1);
    return last ? [[p, last.close] as const] : [];
  });
  return new Map([...closes, ...earlier]);
}

async function companyNames(symbols: readonly string[]): Promise<Map<string, string>> {
  if (symbols.length === 0) return new Map();
  const found = await allPages<{ symbol: string; name: string }>((from, to) => table("nse_securities").select("symbol,name")
    .in("symbol", [...symbols]).order("symbol").range(from, to) as unknown as Answer<{ symbol: string; name: string }>);
  return new Map(found.map((s) => [s.symbol, s.name]));
}

export type Totals = { today: string; newest: string | null; week: Summary; month: Summary; names: Map<string, string> };

/** The 7 and 30 day totals from one read of the month's market trades. */
export async function loadTotals(now = new Date()): Promise<Totals> {
  const today = istDay(now.toISOString());
  const since = windowStart(today, 30);
  const trades = await allPages<Trade>((from, to) => table("nse_insider_trades").select(COLUMNS)
    .or(`traded_to.gte.${since},and(traded_to.is.null,disclosed_at.gte.${since})`)
    .in("transaction", ["buy", "sell"]).ilike("mode", "market%")
    .order("disclosed_at", { ascending: false }).order("disclosure_id", { ascending: false })
    .range(from, to) as unknown as Answer<Trade>);
  const closes = await loadCloses(trades);
  const week = summarize(trades, closes, windowStart(today, 7), today);
  const month = summarize(trades, closes, since, today);
  const shown = [week, month].flatMap((s) => [...s.buying, ...s.selling]).map((r) => r.symbol);
  return { today, newest: trades[0] ? istDay(trades[0].disclosed_at) : null, week, month, names: await companyNames([...new Set(shown)]) };
}

/** Symbols whose company name or symbol holds the words typed. */
async function matchingSymbols(term: string): Promise<string[]> {
  const found = await read<{ symbol: string }>(table("nse_securities").select("symbol")
    .or(`name.ilike."*${term}*",symbol.ilike."*${term}*"`).order("symbol").limit(100));
  return found.map((s) => s.symbol);
}

export type TradePage = { rows: TradeRow[]; more: boolean };

type Query = ReturnType<ReturnType<typeof table>["select"]>;

function narrowed(base: unknown, { side, mode, kind }: Filters, symbols: string[] | null): Query {
  let query = base as Query;
  if (mode === "market") query = query.ilike("mode", "market%").in("transaction", ["buy", "sell"]);
  if (side !== "all") query = query.eq("transaction", side === "bought" ? "buy" : "sell");
  if (kind === "others") query = query.or(`category.is.null,category.in.(${GROUPS.others.map((c) => `"${c}"`).join(",")})`);
  else if (kind !== "all") query = query.in("category", GROUPS[kind]);
  return symbols ? query.in("symbol", symbols) : query;
}

/** One page of disclosed trades, newest filing first. */
export async function loadTrades(filters: Filters, page: number): Promise<TradePage> {
  const term = searchTerm(filters.company);
  const symbols = term ? await matchingSymbols(term) : null;
  if (symbols && symbols.length === 0) return { rows: [], more: false };
  const ordered = table("nse_insider_trades").select(COLUMNS).order("disclosed_at", { ascending: false }).order("disclosure_id", { ascending: false }).range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  const trades = await read<Trade>(narrowed(ordered, filters, symbols));
  const [closes, names] = await Promise.all([loadCloses(trades), companyNames([...new Set(trades.map((t) => t.symbol))])]);
  const rows = trades.map((t) => ({ ...t, company: names.get(t.symbol) ?? t.symbol, check: isMarket(t) && isEquity(t) ? priceCheck(t, closes) : null }));
  return { rows, more: trades.length === PAGE_SIZE };
}
