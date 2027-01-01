/** Lines of business beside each other, from the industry_moves view (migration 20270102130000). */
import { supabase } from "@/integrations/supabase/client";
import type { Period } from "@/lib/periods";
import type { PeerFigures } from "@/lib/business-peers";

const MAX_ROWS = 500;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export type Changes = Record<`change_${Period}`, number | null>;
export type IndustryMove = Changes & { industry: string; companies: number; rising: number; trade_date: string; market_cap_cr: number | null; pe: number | null };
export type IndustryCompany = Omit<PeerFigures, "sub_industry"> & { change_1m: number | null; change_1y: number | null };

/** BSE's name with its spacing mended: "E-Retail/ E-Commerce". */
export const industryName = (name: string): string => name.replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ").trim();

export async function loadIndustryMoves(): Promise<IndustryMove[]> {
  const { data, error } = await table("industry_moves").select("*").order("market_cap_cr", { ascending: false, nullsFirst: false }).limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as IndustryMove[];
}

/** The companies of one line of business, largest first. */
export async function loadIndustryCompanies(industry: string): Promise<IndustryCompany[]> {
  const { data, error } = await table("listed_company_figures").select("symbol,name,close,change_pct,market_cap_cr,pe,high_52,low_52,trade_date").eq("sub_industry", industry).limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  const companies = (data ?? []) as unknown as Omit<IndustryCompany, "change_1m" | "change_1y">[];
  if (companies.length === 0) return [];
  const spans = await table("stock_period_returns").select("symbol,change_1m,change_1y").in("symbol", companies.map((c) => c.symbol)).limit(MAX_ROWS);
  if (spans.error) throw new Error(spans.error.message);
  const moved = new Map((spans.data as unknown as Pick<IndustryCompany, "symbol" | "change_1m" | "change_1y">[]).map((r) => [r.symbol, r]));
  return companies.map((c) => ({ ...c, change_1m: moved.get(c.symbol)?.change_1m ?? null, change_1y: moved.get(c.symbol)?.change_1y ?? null }))
    .sort((a, b) => (b.market_cap_cr ?? -1) - (a.market_cap_cr ?? -1));
}

/** The three that moved most each way over a period; none twice when there are few. */
export function furthest(rows: readonly IndustryMove[], period: Period, count = 3): { up: IndustryMove[]; down: IndustryMove[] } {
  const key = `change_${period}` as const;
  const sorted = rows.filter((r) => r[key] !== null).sort((a, b) => b[key]! - a[key]!);
  return { up: sorted.slice(0, count), down: sorted.slice(Math.max(count, sorted.length - count)).reverse() };
}
