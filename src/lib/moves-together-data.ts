/** What can be compared on /global-markets/moves-together, and where each monthly series comes from. */
import { supabase } from "@/integrations/supabase/client";
import { globalHistory } from "@/lib/market-data";
import { INSTRUMENTS, instrumentOf } from "@/lib/market-pages";
import { NIFTY } from "@/lib/world-instruments";
import { monthEndSeries, seriesFrom, type Series } from "@/lib/moves-together";
import { allPages } from "../../supabase/functions/_shared/paging";

export type Asset = { symbol: string; name: string; short: string };
export const USD = "INR=X";
const EUR = "EURINR=X";
const asset = (symbol: string, name: string, short = name): Asset => ({ symbol, name, short });

/** The grid. An asset without a stored series is left out of the page, not shown empty. */
export const GRID: Asset[] = [
  asset(NIFTY, "Nifty 50"), asset("^GSPC", "S&P 500"), asset("^IXIC", "Nasdaq Composite", "Nasdaq"), asset("^STOXX50E", "Euro Stoxx 50"),
  asset("^N225", "Nikkei 225"), asset("000001.SS", "Shanghai Composite", "Shanghai"), asset("^HSI", "Hang Seng"),
  asset("GC=F", "Gold"), asset("SI=F", "Silver"), asset("BZ=F", "Brent crude", "Brent oil"), asset("HG=F", "Copper"),
  asset(USD, "US dollar in rupees", "US dollar"), asset(EUR, "Euro in rupees", "Euro"), asset("BTC-USD", "Bitcoin"),
];

/** NSE's sector indices, by month since December 2015 (index_months). */
const SECTORS = ["Nifty Bank", "Nifty Financial Services", "Nifty IT", "Nifty Pharma", "Nifty Auto", "Nifty FMCG", "Nifty Metal", "Nifty Energy", "Nifty Realty", "Nifty Infrastructure", "Nifty PSU Bank", "Nifty Media", "Nifty Next 50"];
export const NSE_PREFIX = "nse:";

export const isRupeeRate = (symbol: string): boolean => symbol.endsWith("INR=X");

export type Group = { label: string; assets: Asset[] };
const isSectorFund = ({ item, market }: (typeof INSTRUMENTS)[number]) => market.groups.some((g) => g.id === "sectors" && g.items.includes(item));
const catalog = (pick: (i: (typeof INSTRUMENTS)[number]) => boolean): Asset[] =>
  // A US sector fund is stored under the sector's name alone ("Energy"), which would read as a company.
  INSTRUMENTS.filter(pick).map((i) => asset(i.item.symbol, isSectorFund(i) ? `${i.item.name} (sector fund)` : i.item.name)).sort((a, b) => a.name.localeCompare(b.name));
const kindOf = (i: (typeof INSTRUMENTS)[number]) => i.item.kind ?? "price";
const inMoney = (i: (typeof INSTRUMENTS)[number]) => kindOf(i) === "price" || kindOf(i) === "index";

/** Every choice of "pick any two", before asking which have a series. */
export const GROUPS: Group[] = [
  { label: "Indices", assets: [asset(NIFTY, "Nifty 50"), ...catalog((i) => kindOf(i) === "index" && i.item.symbol !== NIFTY)] },
  { label: "Indian sector indices", assets: SECTORS.map((name) => asset(`${NSE_PREFIX}${name}`, name)) },
  { label: "Currencies in rupees", assets: INSTRUMENTS.filter((i) => isRupeeRate(i.item.symbol)).map(({ item }) => asset(item.symbol, `${item.name} in rupees`)) },
  { label: "Commodities", assets: catalog((i) => i.market.slug === "commodities" && inMoney(i)) },
  { label: "Coins", assets: catalog((i) => i.market.slug === "crypto" && inMoney(i)) },
  { label: "Companies and funds", assets: catalog((i) => !["commodities", "crypto"].includes(i.market.slug) && kindOf(i) === "price") },
];
const NAMES = new Map([...GROUPS.flatMap((g) => g.assets), ...GRID].map((a) => [a.symbol, a.name]));
export const nameOf = (symbol: string): string => NAMES.get(symbol) ?? instrumentOf(symbol)?.item.name ?? symbol;

export type Stored = { series: Series; asOf: string | null };
const NOTHING: Stored = { series: new Map(), asOf: null };
type Row = { symbol: string; growth: { from: string; inr: number[] } | null; as_of: string | null };
const IN_CHUNK = 150;
const table = () => supabase.from("world_instruments" as never);

/** The dollar in rupees by month, from the daily rate we store; its stored instrument row has no monthly series. */
async function dollarInRupees(): Promise<Stored> {
  const since = new Date(Date.now() - 10.1 * 365.25 * 86_400_000).toISOString().slice(0, 10);
  const bars = await globalHistory("USDINR.FOREX", since);
  return { series: monthEndSeries(bars.map((b) => ({ date: b.trade_date, close: Number(b.close) }))), asOf: bars.at(-1)?.trade_date ?? null };
}

/** ilike with no wildcard: our lists and NSE's file differ in the case of a name. */
async function nseIndex(name: string): Promise<Stored> {
  const days = await allPages<{ trade_date: string; close: number | null }>((from, to) =>
    supabase.from("index_months" as never).select("trade_date,close").ilike("index_name", name).order("trade_date").range(from, to));
  return { series: monthEndSeries(days.map((d) => ({ date: d.trade_date, close: Number(d.close) }))), asOf: days.at(-1)?.trade_date ?? null };
}

async function instruments(symbols: string[]): Promise<Map<string, Stored>> {
  if (symbols.length === 0) return new Map();
  const { data, error } = await table().select("symbol,growth:stats->growth,as_of:stats->>as_of").in("symbol", symbols);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as unknown as Row[]).map((r) => [r.symbol, { series: seriesFrom(r.growth), asOf: r.as_of }]));
}

/** Monthly rupee levels for each symbol asked for; one with nothing stored comes back empty. */
export async function getSeries(symbols: string[]): Promise<Map<string, Stored>> {
  const indices = symbols.filter((s) => s.startsWith(NSE_PREFIX));
  const stored = await instruments(symbols.filter((s) => !s.startsWith(NSE_PREFIX)));
  const extra = await Promise.all([
    ...indices.map(async (s): Promise<[string, Stored]> => [s, await nseIndex(s.slice(NSE_PREFIX.length))]),
    ...(symbols.includes(USD) && !stored.get(USD)?.series.size ? [dollarInRupees().then((d): [string, Stored] => [USD, d])] : []),
  ]);
  const all = new Map([...stored, ...extra]);
  return new Map(symbols.map((s) => [s, all.get(s) ?? NOTHING]));
}

/** Which catalog symbols have a monthly series. Sector indices and the dollar always do. */
export async function getAvailable(): Promise<Set<string>> {
  const symbols = GROUPS.flatMap((g) => g.assets.map((a) => a.symbol)).filter((s) => !s.startsWith(NSE_PREFIX));
  const chunks = Array.from({ length: Math.ceil(symbols.length / IN_CHUNK) }, (_, i) => symbols.slice(i * IN_CHUNK, (i + 1) * IN_CHUNK));
  const found = await Promise.all(chunks.map(async (chunk) => {
    const { data, error } = await table().select("symbol").in("symbol", chunk).not("stats->growth->from" as never, "is", null);
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as { symbol: string }[]).map((r) => r.symbol);
  }));
  return new Set([USD, ...SECTORS.map((s) => `${NSE_PREFIX}${s}`), ...found.flat()]);
}
