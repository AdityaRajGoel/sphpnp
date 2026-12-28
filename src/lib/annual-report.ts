import { supabase } from "@/integrations/supabase/client";
import type { Foreign, LargeCustomers, Regions, Years } from "../../supabase/functions/_shared/annual-report";

/** What a company's annual report says about business abroad, large customers and research. */
export type AnnualFacts = {
  fiscal_year: number;
  document_url: string;
  foreign_exchange: Foreign | null;
  regions: Regions | null;
  customers: LargeCustomers | null;
  research: Years | null;
};

export async function loadAnnualFacts(symbol: string): Promise<AnnualFacts | null> {
  const { data, error } = await supabase.from("annual_report_facts" as never)
    .select("fiscal_year,document_url,foreign_exchange,regions,customers,research").eq("symbol", symbol).not("read_at", "is", null).maybeSingle();
  if (error) throw error;
  return (data as unknown as AnnualFacts | null) ?? null;
}

/** "FY26" */
export const fiscalYear = (year: number): string => `FY${String(year).slice(2)}`;

export type RegionShare = { name: string; now: number; before: number | null; pct: number };
const LAST = /^(?:others?\b|rest of|geographies other)/i;

/** Sales by place with each one's share, largest first and "rest of the world" last. */
export function regionShares(regions: Regions | null | undefined): RegionShare[] {
  const total = regions?.total[0] ?? 0;
  if (!regions || total <= 0) return [];
  return regions.rows.filter((r) => r.now !== 0 || r.before).map((r) => ({ ...r, pct: (r.now / total) * 100 }))
    .sort((a, b) => Number(LAST.test(a.name)) - Number(LAST.test(b.name)) || b.now - a.now);
}

/** "None", "1 customer", "3 customers": those that bring a tenth of sales or more. */
export const largeCustomers = (c: LargeCustomers): string => (c.count === 0 ? "None" : c.count === 1 ? "1 customer" : `${c.count} customers`);
