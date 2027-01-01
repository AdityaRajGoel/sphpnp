import { supabase } from "@/integrations/supabase/client";
import { cleanTerm } from "@/lib/search-term";
import type { InsiderTrade } from "@/lib/stock-disclosures";
import type { Colleague, DirectorRow, Seat } from "../../supabase/functions/_shared/directors";
import { nameKey } from "../../supabase/functions/_shared/site-index";

export { directorDescription, directorPath, directorTitle, isIndexed } from "../../supabase/functions/_shared/directors";
export type { Colleague, Seat };

/** One person on listed boards (table `directors`). The director number stays out of what the pages load. */
export type DirectorPage = Pick<DirectorRow, "slug" | "name" | "boards" | "seats" | "colleagues"> & { updated_at: string };
export type DirectorLine = Pick<DirectorRow, "slug" | "name" | "boards" | "seats">;

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export async function loadDirector(slug: string): Promise<DirectorPage | null> {
  const { data, error } = await table("directors").select("slug,name,boards,seats,colleagues,updated_at").eq("slug", slug).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as unknown as DirectorPage | undefined) ?? null;
}

/** "NOMINATION AND REMUNERATION COMMITTEE" -> "Nomination and remuneration (chair)". */
export function committeeName({ name, chair }: Seat["committees"][number]): string {
  const short = name.replace(/\s+/g, " ").replace(/ committee$/i, "").trim().toLowerCase().replace(/\b(?:esg|ipo|qip|it|csr|hr|fpo|alco|m&a)\b/g, (w) => w.toUpperCase());
  return `${short.charAt(0).toUpperCase()}${short.slice(1)}${chair ? " (chair)" : ""}`;
}

/** People on the most boards first; with a search, those whose name has every word typed. */
export async function loadDirectors(typed: string, rows: number): Promise<{ directors: DirectorLine[]; total: number }> {
  let query = table("directors").select("slug,name,boards,seats", { count: "exact" });
  for (const word of nameKey(cleanTerm(typed)).split(" ").filter(Boolean)) query = query.ilike("name_key", `%${word}%`);
  const { data, error, count } = await query.order("boards", { ascending: false }).order("name").order("slug").limit(rows);
  if (error) throw new Error(error.message);
  return { directors: (data ?? []) as unknown as DirectorLine[], total: count ?? 0 };
}

/** For the board on a stock page: each director's address and other boards, by director number. */
export type BoardMember = { din: string; slug: string; symbols: string[] };
export async function loadBoardMembers(dins: readonly string[]): Promise<BoardMember[]> {
  if (dins.length === 0) return [];
  const { data, error } = await table("directors").select("din,slug,seats").in("din", [...dins]).limit(200);
  // The links are an extra: without them the board list still shows.
  if (error) return [];
  return ((data ?? []) as unknown as Pick<DirectorRow, "din" | "slug" | "seats">[]).map((d) => ({ din: d.din, slug: d.slug, symbols: d.seats.map((s) => s.symbol) }));
}

export async function loadMarketValues(symbols: readonly string[]): Promise<Map<string, number>> {
  const { data, error } = await table("stock_lite_metrics").select("symbol,market_cap_cr").in("symbol", [...symbols]);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as unknown as { symbol: string; market_cap_cr: number | null }[]).flatMap((r) => (r.market_cap_cr ? [[r.symbol, r.market_cap_cr] as const] : [])));
}

export type OwnTrade = InsiderTrade & { symbol: string };
const TRADES_READ = 1000;

/** The words of a name in any order: "BIRLA KUMAR MANGALAM" and "Kumar Mangalam Birla". */
const nameWords = (name: string) => nameKey(name.replace(/\b(?:mr|mrs|ms|dr|shri|smt)\b\.?/gi, " ")).split(" ").sort().join(" ");

/** Trades disclosed under this person's name in the companies they direct. The same name in another company may be someone else. */
export function ownTrades(trades: readonly OwnTrade[], name: string): OwnTrade[] {
  const own = nameWords(name);
  // One word is too little to go by.
  return own.includes(" ") ? trades.filter((t) => nameWords(t.person) === own) : [];
}

export async function loadOwnTrades(name: string, symbols: readonly string[]): Promise<OwnTrade[]> {
  const { data, error } = await table("nse_insider_trades")
    .select("symbol,disclosure_id,person,category,transaction,mode,security,quantity,value,value_fits,traded_to,disclosed_at,xbrl_url")
    .in("symbol", [...symbols]).eq("repeated", false).order("disclosed_at", { ascending: false, nullsFirst: false }).limit(TRADES_READ);
  if (error) throw new Error(error.message);
  return ownTrades((data ?? []) as unknown as OwnTrade[], name);
}
