import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** An NSE company a reader can jump to. `size` is its market value in crore, known for the larger ones. */
export type Listed = { symbol: string; name: string; size: number | null };

const SHOWN = 20;
const NO_MATCH = 9;

const plain = (text: string) => text.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

/** How well a company fits, best first: its exact symbol, a symbol or name that starts so, words of the name, any part of it. */
function fit(stock: Listed, query: string): number {
  const symbol = plain(stock.symbol);
  const name = plain(stock.name);
  if (symbol === query) return 0;
  if (symbol.startsWith(query) || name.startsWith(query)) return 1;
  const words = name.split(" ");
  if (query.split(" ").every((q) => words.some((w) => w.startsWith(q)))) return 2;
  return symbol.includes(query) || name.includes(query) ? 3 : NO_MATCH;
}

/** The companies that fit what is typed, larger ones first among equals. The largest of all before anything is typed. */
export function findStocks(stocks: readonly Listed[], typed: string, count = SHOWN): Listed[] {
  const query = plain(typed);
  return stocks
    .map((stock) => ({ stock, rank: query ? fit(stock, query) : 0 }))
    .filter((s) => s.rank < NO_MATCH)
    .sort((a, b) => a.rank - b.rank || (b.stock.size ?? 0) - (a.stock.size ?? 0) || a.stock.name.localeCompare(b.stock.name))
    .slice(0, count)
    .map((s) => s.stock);
}

type Answer<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Every company on NSE, with the market value of those the screener covers. */
export async function loadListed(): Promise<Listed[]> {
  const [listed, tracked] = await Promise.all([
    allPages<{ symbol: string; name: string }>((from, to) => supabase.from("nse_securities" as never).select("symbol,name").order("symbol").range(from, to) as unknown as Answer<{ symbol: string; name: string }>),
    allPages<{ symbol: string; name: string; market_cap: number | null }>((from, to) => supabase.from("screener_stocks").select("symbol,name,market_cap").order("symbol").range(from, to) as unknown as Answer<{ symbol: string; name: string; market_cap: number | null }>),
  ]);
  const known = new Map(tracked.map((s) => [s.symbol, { symbol: s.symbol, name: s.name, size: s.market_cap }]));
  return [...known.values(), ...listed.filter((s) => !known.has(s.symbol)).map((s) => ({ ...s, size: null }))];
}
