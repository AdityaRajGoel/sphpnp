import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * Reads for the monthly datasets sync-monthly-data fills (migration
 * 20261211130000_monthly_datasets.sql): AMFI category flows and SIP, NSDL FPI
 * by asset class, CDSL demat accounts - plus the pure aggregations the
 * Mutual fund flows, FPI by asset class and Market participation sections use.
 */

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const MONTHS_SHOWN = 24;
const monthsAgo = (n: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)).toISOString().slice(0, 10);
};

export const MF_GROUPS = ["Equity", "Debt", "Hybrid", "Passive", "Solution", "Other"] as const;
export type MfGroupName = (typeof MF_GROUPS)[number];

export type MfCategoryRow = {
  month: string; grp: MfGroupName; section: string; category: string;
  schemes: number | null; folios: number | null; mobilised_cr: number | null; redeemed_cr: number | null; net_cr: number | null; aum_cr: number | null;
};
export type MfTotalRow = { month: string; category: string; folios: number | null; net_cr: number | null; aum_cr: number | null };
export type SipRow = {
  month: string; contribution_cr: number | null; outstanding_accounts_lakh: number | null; new_sips_lakh: number | null;
  discontinued_lakh: number | null; contributing_accounts_lakh: number | null; sip_aum_cr: number | null;
};
export type FpiMonthlyRow = {
  month: string; partial: boolean;
  equity_cr: number | null; debt_general_cr: number | null; debt_vrr_cr: number | null; debt_far_cr: number | null; hybrid_cr: number | null;
  mf_equity_cr: number | null; mf_debt_cr: number | null; mf_hybrid_cr: number | null; mf_solution_cr: number | null; mf_other_cr: number | null;
  aif_cr: number | null; total_cr: number | null;
};
export type DematRow = { depository: string; as_of: string; accounts: number };

export const MF_CATEGORY_COLUMNS = "month,grp,section,category,schemes,folios,mobilised_cr,redeemed_cr,net_cr,aum_cr";

/** Open-ended category rows for the last 24 months (about 60 a month, so read in pages). */
export function loadMfCategories(): Promise<MfCategoryRow[]> {
  const since = monthsAgo(MONTHS_SHOWN - 1);
  return allPages<MfCategoryRow>((from, to) =>
    table("amfi_mf_monthly").select(MF_CATEGORY_COLUMNS).eq("part", "open").eq("kind", "category").not("grp", "is", null)
      .gte("month", since).order("month").order("section").order("category").range(from, to) as never);
}

/** AMFI's open-ended and grand totals per month. */
export async function loadMfTotals(): Promise<MfTotalRow[]> {
  const { data, error } = await table("amfi_mf_monthly").select("month,category,folios,net_cr,aum_cr").eq("kind", "total")
    .in("category", ["Total A-Open ended Schemes", "Grand Total"]).gte("month", monthsAgo(MONTHS_SHOWN - 1)).order("month").limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MfTotalRow[];
}

export async function loadSip(): Promise<SipRow[]> {
  const { data, error } = await table("amfi_sip_monthly").select("*").gte("month", monthsAgo(MONTHS_SHOWN - 1)).order("month").limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SipRow[];
}

export async function loadFpiMonthly(): Promise<FpiMonthlyRow[]> {
  const { data, error } = await table("fpi_monthly").select("*").gte("month", monthsAgo(MONTHS_SHOWN - 1)).order("month").limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as FpiMonthlyRow[];
}

export async function loadDematAccounts(): Promise<DematRow[]> {
  const { data, error } = await table("depository_accounts").select("depository,as_of,accounts").order("as_of").limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as DematRow[];
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

const sum = (values: (number | null)[]): number => values.reduce<number>((a, v) => a + (v ?? 0), 0);

/** Net flow in crore per month for one group, oldest first. */
export function netFlowByMonth(rows: MfCategoryRow[], grp: MfGroupName): { month: string; net_cr: number }[] {
  const byMonth = new Map<string, number>();
  for (const r of rows) if (r.grp === grp) byMonth.set(r.month, (byMonth.get(r.month) ?? 0) + (r.net_cr ?? 0));
  return [...byMonth].map(([month, net_cr]) => ({ month, net_cr })).sort((a, b) => a.month.localeCompare(b.month));
}

/** Month-end assets by group for one month, largest first, with each group's share of the total. */
export function aumMix(rows: MfCategoryRow[], month: string): { grp: MfGroupName; aum_cr: number; share: number }[] {
  const inMonth = rows.filter((r) => r.month === month);
  const total = sum(inMonth.map((r) => r.aum_cr));
  return MF_GROUPS.map((grp) => ({ grp, aum_cr: sum(inMonth.filter((r) => r.grp === grp).map((r) => r.aum_cr)) }))
    .filter((g) => g.aum_cr > 0)
    .map((g) => ({ ...g, share: total > 0 ? g.aum_cr / total : 0 }))
    .sort((a, b) => b.aum_cr - a.aum_cr);
}

/** One group's categories in a month, by net flow (largest inflow first). */
export function categoriesOfMonth(rows: MfCategoryRow[], month: string, grp: MfGroupName): MfCategoryRow[] {
  return rows.filter((r) => r.month === month && r.grp === grp && (r.schemes ?? 0) > 0)
    .sort((a, b) => (b.net_cr ?? 0) - (a.net_cr ?? 0));
}

export const FPI_CLASSES = [
  { key: "equity", label: "Equity", pick: (r: FpiMonthlyRow) => r.equity_cr },
  { key: "debt", label: "Debt", pick: (r: FpiMonthlyRow) => (r.debt_general_cr === null && r.debt_vrr_cr === null && r.debt_far_cr === null ? null : sum([r.debt_general_cr, r.debt_vrr_cr, r.debt_far_cr])) },
  { key: "hybrid", label: "Hybrid", pick: (r: FpiMonthlyRow) => r.hybrid_cr },
  { key: "mf", label: "Mutual funds", pick: (r: FpiMonthlyRow) => sum([r.mf_equity_cr, r.mf_debt_cr, r.mf_hybrid_cr, r.mf_solution_cr, r.mf_other_cr]) },
  { key: "aif", label: "AIFs", pick: (r: FpiMonthlyRow) => r.aif_cr },
  { key: "total", label: "Total", pick: (r: FpiMonthlyRow) => r.total_cr },
] as const;
export type FpiClassKey = (typeof FPI_CLASSES)[number]["key"];

export function fpiClassSeries(rows: FpiMonthlyRow[], key: FpiClassKey): { month: string; net_cr: number; partial: boolean }[] {
  const pick = FPI_CLASSES.find((c) => c.key === key)!.pick;
  return rows.flatMap((r) => {
    const v = pick(r);
    return v === null ? [] : [{ month: r.month, net_cr: v, partial: r.partial }];
  });
}

/** "2026-11-01" -> "Nov 2026" (UTC, so no timezone shifts the month). */
export const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
export const monthTick = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

export const crore = (v: number) => `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr`;
/** ₹ crore with its sign as a character, never a colour. */
export const signedCrore = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${crore(v)}`;
/** 8,88,835 crore -> "₹88.9 lakh crore". */
export const lakhCrore = (cr: number) => `₹${(cr / 100_000).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh crore`;
/** 198425004 -> "19.84 crore". */
export const croreCount = (n: number) => `${(n / 10_000_000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} crore`;
