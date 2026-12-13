import { supabase } from "@/integrations/supabase/client";
import type { AssetClass, NpsGroup, NpsPlan } from "../../supabase/functions/_shared/nps";

export type { AssetClass, NpsGroup, NpsPlan };

export type NpsScheme = {
  scheme_id: string;
  scheme_name: string;
  pfm: string;
  pfm_short: string;
  scheme_group: NpsGroup;
  asset_class: AssetClass | null;
  plan: NpsPlan;
  nav_date: string;
  nav: number;
  history_from: string;
  ret_1d: number | null;
  ret_1m: number | null;
  ret_3m: number | null;
  ret_6m: number | null;
  ret_1y: number | null;
  ret_3y: number | null;
  ret_5y: number | null;
};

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

const ACRONYM = new Set(["NPS", "APY", "UPS", "CG", "II", "I"]);
const titleCase = (text: string) =>
  text.split(" ").map((w) => (ACRONYM.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ");

/**
 * A readable scheme name. The fixed schemes every fund manager runs are named
 * from their group (the file spells them a dozen ways); the fund houses' own
 * schemes keep their name from "NPS" on, without the trust and plan words.
 */
export function npsDisplayName(name: string, group: NpsGroup, assetClass: AssetClass | null = null): string {
  const n = name.toUpperCase();
  if (assetClass && (group === "Tier I" || group === "Tier II")) return `Scheme ${assetClass}, ${group}`;
  switch (group) {
    case "Government": return /CENTRAL/.test(n) ? "Central Government" : /STATE/.test(n) ? "State Government" : "Corporate CG";
    case "APY": return /APY FUND/.test(n) ? "APY Fund" : "Atal Pension Yojana";
    case "Tier II tax saver": return "Tax Saver, Tier II";
    case "Tier II composite": return "Composite, Tier II";
    case "UPS": return /POOL/.test(n) ? "UPS Pool CG" : "UPS CG";
    case "NPS Lite": return "NPS Lite, Govt. pattern";
    case "NPS Vatsalya": return "NPS Vatsalya";
    default: {
      const core = name.replace(/^NPS TRUST\s*-?\s*A\/C\s*-?\s*/i, "");
      const from = core.search(/\bNPS\b/i);
      return titleCase((from >= 0 ? core.slice(from) : core).replace(/[\s-]*\b(POP|DIRECT)\s*$/i, "").replace(/\s+/g, " ").trim());
    }
  }
}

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
