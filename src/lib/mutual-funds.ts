import { supabase } from "@/integrations/supabase/client";
import { cleanNavs, type NavPoint } from "@/lib/sip-backtest";

export type FundNav = { scheme_code: string; scheme_name: string; nav: number; prev_nav: number | null; nav_date: string };
export type FundHistory = { scheme_code: string; scheme_name: string | null; fund_house: string | null; scheme_category: string | null; navs: NavPoint[] };

/** The curated schemes sync-market-feed keeps current from AMFI, largest name first. */
export async function getTrackedFunds(): Promise<FundNav[]> {
  const { data, error } = await (supabase.from("mf_navs" as never) as ReturnType<typeof supabase.from>)
    .select("scheme_code,scheme_name,nav,prev_nav,nav_date")
    .order("scheme_name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as FundNav[]).map((f) => ({ ...f, nav: Number(f.nav), prev_nav: f.prev_nav === null ? null : Number(f.prev_nav) }));
}

export async function getFundHistory(schemeCode: string): Promise<FundHistory> {
  const { data, error } = await supabase.functions.invoke("fetch-mf-history", { body: { scheme_code: schemeCode } });
  if (error || !data?.success) throw new Error(data?.error ?? error?.message ?? "NAV history unavailable");
  return { ...data.meta, navs: cleanNavs(data.navs) };
}

/** Point-to-point annualised change over `years`, from the NAV nearest that far back. */
export function trailingCagr(navs: readonly NavPoint[], years: number): number | null {
  if (navs.length < 2) return null;
  const last = navs[navs.length - 1];
  const target = new Date(`${last.date}T00:00:00Z`);
  target.setUTCFullYear(target.getUTCFullYear() - years);
  const targetIso = target.toISOString().slice(0, 10);
  if (navs[0].date > targetIso) return null;
  const base = [...navs].reverse().find((n) => n.date <= targetIso);
  return base ? (Math.pow(last.nav / base.nav, 1 / years) - 1) * 100 : null;
}

/** Mutual fund research data (mf_schemes, from AMFI) and the helpers the fund pages need. */
export { MF_GROUPS, cleanFundName, normalizeCategory, type MfCategory, type MfGroup } from "../../supabase/functions/_shared/mf-category";

export const median = (values: (number | null)[]): number | null => {
  const v = values.filter((x): x is number => x !== null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

export type MfScheme = {
  scheme_code: string;
  scheme_name: string;
  amc: string | null;
  category: string;
  nse_symbol: string | null;
  nav: number;
  nav_date: string;
  ret_1m: number | null;
  ret_6m: number | null;
  ret_1y: number | null;
  ret_3y: number | null;
  ret_5y: number | null;
};

/** Every scheme in one plan, paged past PostgREST's 1,000-row cap (~1,800 direct). */
export async function loadSchemes(plan: "direct" | "regular"): Promise<MfScheme[]> {
  const out: MfScheme[] = [];
  for (let from = 0; from < 10_000; from += 1000) {
    const { data, error } = await supabase.from("mf_schemes" as never)
      .select("scheme_code,scheme_name,amc,category,nse_symbol,nav,nav_date,ret_1m,ret_6m,ret_1y,ret_3y,ret_5y")
      .eq("plan", plan).order("scheme_code").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as MfScheme[]));
    if ((data ?? []).length < 1000) break;
  }
  return out.map((s) => ({ ...s, nav: Number(s.nav), ret_1m: num(s.ret_1m), ret_6m: num(s.ret_6m), ret_1y: num(s.ret_1y), ret_3y: num(s.ret_3y), ret_5y: num(s.ret_5y) }));
}

/** PostgREST sends numeric columns as strings. */
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
