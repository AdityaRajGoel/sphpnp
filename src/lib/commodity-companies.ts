import { supabase } from "@/integrations/supabase/client";

/**
 * Listed companies in a commodity's line of business, by BSE's four-level classification
 * (company_profiles.sub_industry). Only where the line plainly names the commodity: a
 * classification is stated here, never an effect of the price on anybody.
 */
const LINES: Record<string, string[]> = {
  "BZ=F": ["Oil Exploration & Production", "Refineries & Marketing"],
  "CL=F": ["Oil Exploration & Production", "Refineries & Marketing"],
  "RB=F": ["Refineries & Marketing"],
  "NG=F": ["LPG/CNG/PNG/LNG Supplier", "Gas Transmission/Marketing", "Trading - Gas"],
  "GC=F": ["Gems, Jewellery And Watches", "Precious Metals"],
  "HG=F": ["Copper"],
  "ALI=F": ["Aluminium"],
  "SB=F": ["Sugar"],
  "ZL=F": ["Edible Oil"],
};
const SHOWN = 8;

export const linesFor = (symbol: string): string[] => LINES[symbol] ?? [];

/** `cap` in ₹ crore. */
export type LineCompany = { symbol: string; name: string; line: string; cap: number | null; pe: number | null };

export const largestInLine = (companies: readonly LineCompany[], shown = SHOWN): LineCompany[] =>
  companies
    .filter((c) => c.cap !== null && c.cap > 0)
    .sort((a, b) => b.cap! - a.cap!)
    .slice(0, shown)
    // Only a positive P/E is a multiple.
    .map((c) => ({ ...c, pe: c.pe !== null && c.pe > 0 ? c.pe : null }));

type Answer = PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

async function rows(query: unknown): Promise<Record<string, unknown>[]> {
  const { data, error } = await (query as Answer);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** A line has at most a few dozen companies, far under PostgREST's 1,000 rows. */
export async function loadLineCompanies(lines: readonly string[]): Promise<{ companies: LineCompany[]; total: number }> {
  const profiles = await rows(table("company_profiles").select("symbol,sub_industry").in("sub_industry", [...lines]).order("symbol"));
  const line = new Map(profiles.map((p) => [String(p.symbol), String(p.sub_industry)]));
  if (line.size === 0) return { companies: [], total: 0 };
  const symbols = [...line.keys()];
  // screener_stocks holds the figures the share page shows; the rest come from stock_lite_metrics.
  const [lite, screener, names] = await Promise.all([
    rows(table("stock_lite_metrics").select("symbol,market_cap_cr,pe").in("symbol", symbols)),
    rows(table("screener_stocks").select("symbol,name,market_cap,pe").in("symbol", symbols)),
    rows(table("nse_securities").select("symbol,name").in("symbol", symbols)),
  ]);
  const by = (list: Record<string, unknown>[]) => new Map(list.map((r) => [String(r.symbol), r]));
  const liteBy = by(lite), screenerBy = by(screener), nameBy = by(names);
  const companies = symbols.map((symbol) => {
    const s = screenerBy.get(symbol), l = liteBy.get(symbol);
    return {
      symbol, line: line.get(symbol)!, name: String(s?.name ?? nameBy.get(symbol)?.name ?? symbol),
      cap: num(s?.market_cap) || num(l?.market_cap_cr), pe: num(s?.pe) || num(l?.pe),
    };
  });
  return { companies: largestInLine(companies), total: symbols.length };
}
