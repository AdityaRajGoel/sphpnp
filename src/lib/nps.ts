import { supabase } from "@/integrations/supabase/client";
import type { AssetClass, NpsGroup, NpsPlan } from "../../supabase/functions/_shared/nps";
import type { NpsRow } from "../../supabase/functions/_shared/nps-text";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { NavPoint } from "@/lib/sip-backtest";

export { SCHEME_A_CLOSED, npsDescription, npsDisplayName, npsFunds, npsPath, npsTitle, sameScheme, type NpsFund } from "../../supabase/functions/_shared/nps-text";

export type { AssetClass, NpsGroup, NpsPlan };

export type NpsScheme = NpsRow;

/** In the order the page offers them: the subscriber's own choices first. */
export const NPS_GROUPS: NpsGroup[] = [
  "Tier I", "Tier II", "Tier II tax saver", "Multiple scheme framework", "NPS Vatsalya",
  "Government", "UPS", "APY", "NPS Lite", "Tier II composite",
];

export const ASSET_CLASS: Record<AssetClass, { name: string; desc: string }> = {
  E: { name: "Equity (E)", desc: "Shares, mostly of large companies; up to 75% of a Tier I account under active choice." },
  C: { name: "Corporate debt (C)", desc: "Bonds and debentures issued by companies and public-sector bodies." },
  G: { name: "Government securities (G)", desc: "Central and state government bonds." },
  A: { name: "Alternative assets (A)", desc: "REITs, InvITs and AIFs. Discontinued from 16 January 2026." },
};

export const PLAN_LABEL: Record<NpsPlan, string> = { regular: "Through a PoP", direct: "Direct", gs: "Govt. subscribers" };

/** Every scheme with its latest NAV and returns (~280 rows, under one PostgREST page of 1,000). */
export async function loadNpsSchemes(): Promise<NpsScheme[]> {
  const { data, error } = await supabase.from("nps_scheme_returns" as never).select("*").order("scheme_id").range(0, 999);
  if (error) throw new Error(error.message);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return ((data ?? []) as NpsScheme[]).map((r) => ({
    ...r, nav: Number(r.nav), ret_1d: num(r.ret_1d), ret_1m: num(r.ret_1m), ret_3m: num(r.ret_3m),
    ret_6m: num(r.ret_6m), ret_1y: num(r.ret_1y), ret_3y: num(r.ret_3y), ret_5y: num(r.ret_5y),
  }));
}

/** A plan's NAVs from its first to its latest. The latest is the row's own date, which for a closed scheme is its last real NAV. */
export async function loadNpsNavs(scheme: Pick<NpsScheme, "scheme_id" | "nav_date">): Promise<NavPoint[]> {
  const rows = await allPages<{ nav_date: string; nav: number | string }>((from, to) =>
    supabase.from("nps_navs" as never).select("nav_date,nav").eq("scheme_id", scheme.scheme_id).lte("nav_date", scheme.nav_date).order("nav_date").range(from, to) as never);
  return rows.map((r) => ({ date: r.nav_date, nav: Number(r.nav) })).filter((r) => r.nav > 0);
}
