import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** A company listed on NSE. `size` is its market value in crore, known for the larger ones. */
export type Listed = { symbol: string; name: string; size: number | null };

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
