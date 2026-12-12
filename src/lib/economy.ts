import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * Reads for /economy, /economy/rates and /regulatory-updates: RBI policy rates and FBIL
 * reference rates, the regulatory feed, and the World Bank annual series. MoSPI's monthly
 * series and the global-market history come from market-data.ts (macroSeries, globalHistory).
 */

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export type PolicyRate = {
  effective_date: string; event: "mpc" | "crr"; decision: "hike" | "cut" | "hold" | null;
  repo_rate: number; sdf_rate: number; msf_rate: number; bank_rate: number; crr: number; slr: number;
  stance: string | null; mpc_meeting: string | null; source_url: string;
};
export type ReferenceRate = { rate_date: string; currency: "USD" | "EUR" | "GBP" | "JPY"; per_units: number; rate: number };
export type RegulatorySource = "rbi" | "sebi" | "nse";
export type RegulatoryUpdate = { source: RegulatorySource; url: string; title: string; category: string; published_at: string };
export type WorldBankPoint = { indicator_code: string; year: number; value: number };

export const SOURCE_LABEL: Record<RegulatorySource, string> = { rbi: "RBI", sebi: "SEBI", nse: "NSE" };

const num = (v: unknown) => Number(v);

/** Every policy-rate row, oldest first (about 30). */
export async function policyRates(): Promise<PolicyRate[]> {
  const { data, error } = await table("rbi_policy_rates").select("*").order("effective_date");
  if (error) throw new Error(error.message);
  return ((data ?? []) as PolicyRate[]).map((r) => ({
    ...r, repo_rate: num(r.repo_rate), sdf_rate: num(r.sdf_rate), msf_rate: num(r.msf_rate), bank_rate: num(r.bank_rate), crr: num(r.crr), slr: num(r.slr),
  }));
}

/** FBIL reference rates published by RBI since `since` (ISO date), oldest first. A year is ~1,000 rows, so read in pages. */
export async function referenceRates(since: string): Promise<ReferenceRate[]> {
  const rows = await allPages<ReferenceRate>((from, to) =>
    table("rbi_reference_rates").select("rate_date,currency,per_units,rate").gte("rate_date", since)
      .order("rate_date").order("currency").range(from, to) as never);
  return rows.map((r) => ({ ...r, rate: num(r.rate) }));
}

/** India's World Bank annual indicators (CPI inflation, GDP growth, GDP per capita), oldest year first. */
export async function worldBankIndia(): Promise<WorldBankPoint[]> {
  const { data, error } = await table("macro_indicators").select("indicator_code,year,value").eq("country_code", "IND").order("year");
  if (error) throw new Error(error.message);
  return ((data ?? []) as WorldBankPoint[]).map((r) => ({ ...r, value: num(r.value) }));
}

export const REGULATORY_PAGE_SIZE = 50;

/** One page of regulatory updates, newest first, filtered on the server; `total` is the count of all matches. */
export async function regulatoryUpdates(opts: { source?: RegulatorySource | "all"; q?: string; page?: number; size?: number }): Promise<{ rows: RegulatoryUpdate[]; total: number }> {
  const size = opts.size ?? REGULATORY_PAGE_SIZE;
  const from = (opts.page ?? 0) * size;
  let query = table("regulatory_updates").select("source,url,title,category,published_at", { count: "exact" });
  if (opts.source && opts.source !== "all") query = query.eq("source", opts.source);
  // Strip what would break PostgREST's ilike pattern; the search is a plain substring match.
  const q = (opts.q ?? "").replace(/[%_,()*\\]/g, " ").trim();
  if (q) query = query.ilike("title", `%${q}%`);
  const { data, error, count } = await query.order("published_at", { ascending: false }).range(from, from + size - 1);
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as RegulatoryUpdate[], total: count ?? 0 };
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** The row in force today: the newest by effective date. */
export function currentPolicy(rows: PolicyRate[]): PolicyRate | null {
  return rows.length ? rows[rows.length - 1] : null;
}

/** Percentage-point change of the repo rate at an MPC row, against the row before it. */
export function repoChange(rows: PolicyRate[], index: number): number {
  return index === 0 ? 0 : Math.round((rows[index].repo_rate - rows[index - 1].repo_rate) * 100) / 100;
}

/** Latest and previous values of a currency's series, and the move between them in percent. */
export function latestMove(rows: ReferenceRate[], currency: ReferenceRate["currency"]): { latest: ReferenceRate; previous: ReferenceRate | null; changePct: number | null } | null {
  const series = rows.filter((r) => r.currency === currency);
  const latest = series[series.length - 1];
  if (!latest) return null;
  const previous = series.length > 1 ? series[series.length - 2] : null;
  return { latest, previous, changePct: previous ? ((latest.rate - previous.rate) / previous.rate) * 100 : null };
}

export type TbillPoint = { as_of: string; tenor: string; tenor_days: number; rate: number };
export type MiborPoint = { benchmark: "overnight" | "1m" | "3m"; rate_date: string; rate: number };

/** FBIL's T-bill curve for the newest publication day stored, and the day before it for comparison. */
export async function tbillCurves(): Promise<{ latest: TbillPoint[]; previous: TbillPoint[] }> {
  const { data, error } = await table("fbil_tbill_curve").select("as_of,tenor,tenor_days,rate").order("as_of", { ascending: false }).order("tenor_days").limit(200);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as TbillPoint[]).map((r) => ({ ...r, rate: num(r.rate) }));
  const dates = [...new Set(rows.map((r) => r.as_of))];
  return { latest: rows.filter((r) => r.as_of === dates[0]), previous: rows.filter((r) => r.as_of === dates[1]) };
}

/** MIBOR history since `since` (ISO date), oldest first (a few hundred rows). */
export async function miborHistory(since: string): Promise<MiborPoint[]> {
  const rows = await allPages<MiborPoint>((from, to) =>
    table("fbil_mibor").select("benchmark,rate_date,rate").gte("rate_date", since).order("rate_date").order("benchmark").range(from, to) as never);
  return rows.map((r) => ({ ...r, rate: num(r.rate) }));
}
