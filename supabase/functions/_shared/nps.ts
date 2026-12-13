/**
 * National Pension System NAVs from NPS Trust's daily file
 * (https://npstrust.org.in/nav-report-excel): a tab-separated text file, despite
 * the .xls name, with one row per scheme for the latest NAV date. No key, no
 * third party. Pure: no I/O. sync-nps does the fetching and writing.
 */

export const NPS_NAV_URL = "https://npstrust.org.in/nav-report-excel";

export type NpsNavRow = { scheme_id: string; nav_date: string; pfm: string; scheme_name: string; nav: number };

export type NpsGroup =
  | "Tier I" | "Tier II" | "Tier II tax saver" | "Tier II composite" | "Government" | "UPS"
  | "APY" | "NPS Lite" | "NPS Vatsalya" | "Multiple scheme framework";

/** E equity, C corporate debt, G government securities, A alternative assets (closed to new money in 2026). */
export type AssetClass = "E" | "C" | "G" | "A";
/** regular = through a Point of Presence; gs = the variant for government-sector subscribers who choose their own scheme. */
export type NpsPlan = "regular" | "direct" | "gs";

export type NpsClass = { group: NpsGroup; asset_class: AssetClass | null; plan: NpsPlan };

const HEADER = /SCHEME ID\tSCHEME NAME\tNAV VALUE/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Every well-formed row; headerFound is false when the file is not the NAV report (an error page, a changed layout). */
export function parseNpsNavFile(text: string): { rows: NpsNavRow[]; headerFound: boolean } {
  const lines = text.split(/\r?\n/);
  if (!lines.some((l) => HEADER.test(l))) return { rows: [], headerFound: false };
  const rows: NpsNavRow[] = [];
  for (const line of lines) {
    const [, date, pfm, id, name, value] = line.split("\t").map((c) => c?.trim());
    const nav = Number(value);
    if (!ISO.test(date ?? "") || !/^[A-Z]{2}\d{6}$/.test(id ?? "") || !name || !(nav > 0)) continue;
    rows.push({ scheme_id: id, nav_date: date, pfm: pfm ?? "", scheme_name: name, nav });
  }
  return { rows, headerFound: true };
}

/** Tier, asset class and plan, read from the scheme's name: the file carries no other field for them. */
export function classifyNpsScheme(name: string): NpsClass {
  const n = name.toUpperCase();
  const plan: NpsPlan = /\bDIRECT\b/.test(n) ? "direct" : /\bGS\s*$/.test(n) ? "gs" : "regular";
  const tier = /SCHEME\s+([ECGA])\s*-\s*TIER\s*(II|I)\b/.exec(n);
  if (tier) return { group: tier[2] === "II" ? "Tier II" : "Tier I", asset_class: tier[1] as AssetClass, plan };
  const group: NpsGroup =
    /TAX SAVER/.test(n) ? "Tier II tax saver"
      : /COMPOSITE/.test(n) ? "Tier II composite"
      : /\bUPS\b/.test(n) ? "UPS"
      : /ATAL PENSION|\bAPY\b/.test(n) ? "APY"
      : /NPS LITE/.test(n) ? "NPS Lite"
      : /VATSALYA/.test(n) ? "NPS Vatsalya"
      : /CENTRAL GOVT|STATE GOVT|CORPORATE-CG/.test(n) ? "Government"
      : "Multiple scheme framework";
  return { group, asset_class: null, plan };
}

const SHORT: [RegExp, string][] = [
  [/aditya birla/i, "Aditya Birla Sun Life"],
  [/icici/i, "ICICI Prudential"],
  [/kotak/i, "Kotak Mahindra"],
];

const ACRONYMS = new Set(["SBI", "HDFC", "LIC", "UTI", "DSP"]);

/** "HDFC Pension Fund Management Limited" -> "HDFC"; "AXIS PENSION FUND ..." -> "Axis". */
export function pfmShortName(pfm: string): string {
  for (const [re, short] of SHORT) if (re.test(pfm)) return short;
  const cut = pfm.split(/\s+pension\b/i)[0].trim();
  if (ACRONYMS.has(cut.toUpperCase())) return cut.toUpperCase();
  return cut.replace(/\w+/g, (w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
}

/**
 * History for backfill: the series behind NPS Trust's NAV comparison chart
 * (weekly-snapshot-nps-schemes). One request per scheme returns up to `months`
 * of daily points, or the scheme's whole life if shorter. The values are each
 * day's cumulative % change from the first point, rounded to 0.01%, not NAVs.
 */
export const npsHistoryUrl = (schemeId: string, months = 120) =>
  `https://npstrust.org.in/nav-comparison-graphs-details?lnavdata=${pfmCodeOf(schemeId)}&yearval=${months}&subcat=${schemeId}&vaname=NPS`;

/** "SM008010" -> "PFM008": a scheme id starts with its fund manager's number. */
export const pfmCodeOf = (schemeId: string) => `PFM${schemeId.slice(2, 5)}`;

/**
 * NAVs rebuilt from the cumulative % series, anchored on a NAV we hold for
 * `anchorDate` (from the daily file): nav_t = anchorNav × (1 + r_t) / (1 + r_anchor).
 * The 0.01% rounding keeps each rebuilt NAV within about 0.005% of the published
 * one. The anchor day itself is left out (its real NAV is already stored).
 * Anything malformed, or a series without the anchor date, yields nothing.
 */
export function navsFromChart(payload: unknown, anchorDate: string, anchorNav: number): { nav_date: string; nav: number }[] {
  if (!Array.isArray(payload) || !(anchorNav > 0)) return [];
  const points: [string, number][] = [];
  for (const p of payload) {
    if (!Array.isArray(p) || typeof p[0] !== "number" || typeof p[1] !== "number" || !Number.isFinite(p[1]) || p[1] <= -100) return [];
    points.push([new Date(p[0]).toISOString().slice(0, 10), p[1]]);
  }
  const anchor = points.find(([d]) => d === anchorDate);
  if (!anchor) return [];
  const base = anchorNav / (1 + anchor[1] / 100);
  const byDate = new Map(points.filter(([d]) => d < anchorDate));
  return [...byDate].map(([nav_date, r]) => ({ nav_date, nav: Math.round(base * (1 + r / 100) * 10_000) / 10_000 }));
}
