/** How NPS schemes are named, grouped and addressed: the pages, the static files, the search and Ask AI share it. Pure: no I/O. */
import type { AssetClass, NpsGroup, NpsPlan } from "./nps.ts";

/** The day asset class A was discontinued. NPS Trust has published a flat ₹10 for it since, which the view leaves out. */
export const SCHEME_A_CLOSED = "2026-01-16";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

export type NpsRow = {
  scheme_id: string; scheme_name: string; pfm: string; pfm_short: string; scheme_group: NpsGroup; asset_class: AssetClass | null; plan: NpsPlan;
  nav_date: string; nav: number; history_from: string;
  ret_1d: number | null; ret_1m: number | null; ret_3m: number | null; ret_6m: number | null; ret_1y: number | null; ret_3y: number | null; ret_5y: number | null;
};
/** One scheme of one fund manager with its plans, which hold the same money at different charges. */
export type NpsFund = { slug: string; manager: string; scheme: string; name: string; group: NpsGroup; asset_class: AssetClass | null; closed: boolean; plans: NpsRow[] };

const ACRONYM = new Set(["NPS", "APY", "UPS", "CG", "II", "I", "LIC", "SBI", "UTI", "HDFC", "ICICI"]);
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
      // The file has a stray "\\n" typed at the end of one name.
      const core = name.replace(/\\n\s*$/, "").replace(/^NPS TRUST\s*-?\s*A\/C\s*-?\s*/i, "");
      const from = core.search(/\bNPS\b/i);
      return titleCase((from >= 0 ? core.slice(from) : core).replace(/[\s-]*\b(POP|DIRECT)\s*$/i, "").replace(/\s+/g, " ").trim());
    }
  }
}

const slugOf = (text: string): string => text.toLowerCase().replace(/\btier ii\b/g, "tier 2").replace(/\btier i\b/g, "tier 1").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const PLAN_ORDER: NpsPlan[] = ["regular", "direct", "gs"];

/** Every scheme with its plans together, in the managers' alphabetical order. */
export function npsFunds(rows: readonly NpsRow[]): NpsFund[] {
  const bySlug = new Map<string, NpsFund>();
  for (const r of rows) {
    const scheme = npsDisplayName(r.scheme_name, r.scheme_group, r.asset_class);
    const name = /\b(NPS|UPS|APY|Pension)\b/.test(scheme) ? `${r.pfm_short} ${scheme}` : `${r.pfm_short} NPS ${scheme}`;
    const slug = slugOf(name);
    const known = bySlug.get(slug);
    bySlug.set(slug, known ? { ...known, plans: [...known.plans, r] } : { slug, manager: r.pfm_short, scheme, name, group: r.scheme_group, asset_class: r.asset_class, closed: r.asset_class === "A", plans: [r] });
  }
  return [...bySlug.values()]
    .map((f) => ({ ...f, plans: [...f.plans].sort((a, b) => PLAN_ORDER.indexOf(a.plan) - PLAN_ORDER.indexOf(b.plan) || a.scheme_id.localeCompare(b.scheme_id)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const npsPath = (slug: string): string => `/nps/${slug}`;

/** The same scheme run by the other managers: one set of investment rules, ten sets of results. */
export const sameScheme = (all: readonly NpsFund[], own: NpsFund): NpsFund[] => all.filter((f) => f.scheme === own.scheme && f.group === own.group);

const signed = (v: number): string => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;
const day = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const nav4 = (v: number): string => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

export function npsTitle(f: Pick<NpsFund, "name">): string {
  return [`${f.name}: NAV and Returns`, `${f.name}: NAV`, f.name].find((t) => t.length <= TITLE_MAX) ?? f.name.slice(0, TITLE_MAX + 1).replace(/\s+\S*$/, "");
}

export function npsDescription(f: NpsFund): string {
  const p = f.plans[0];
  const over = p.ret_5y !== null ? `, ${signed(p.ret_5y)} a year over five years` : p.ret_3y !== null ? `, ${signed(p.ret_3y)} a year over three years` : p.ret_1y !== null ? `, ${signed(p.ret_1y)} in a year` : "";
  if (f.closed) return `${f.name} was discontinued on ${day(SCHEME_A_CLOSED)}. Its last NAV was ${nav4(p.nav)}${over}.`;
  const lead = `${f.name}: NAV ${nav4(p.nav)} on ${day(p.nav_date)}${over}.`;
  return [`${lead} Its plans, NAV history and returns.`, lead].find((d) => d.length <= DESCRIPTION_MAX) ?? lead.slice(0, DESCRIPTION_MAX);
}
