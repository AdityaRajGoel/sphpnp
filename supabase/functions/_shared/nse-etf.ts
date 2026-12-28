// NSE's ETF board (/api/etf), captured 2026-12-11 (src/test/fixtures/nse-filings/etf.json):
//
//   { timestamp: "11-Dec-2026 16:00:00", navDate: "10-Dec-2026", data: [...], ... }
//
// Per fund: ltP / open / high / low / prevClose / wkhi / wklo / nav are rupees per unit,
// qty is units traded, trdVal is rupees (not lakh or crore: units x about the day's
// average price), chn and per are the day's change in rupees and percent, perChange30d and
// perChange365d are percent. `nav` is the previous day's NAV (navDate) and is "-" or
// absent for funds that do not publish one on the board.
//
// Pure: no fetch, no Deno APIs.

import { isoDate, num } from "./market-files.ts";
import { istTimestamp } from "./nse-filings.ts";

export type EtfRow = {
  symbol: string;
  underlying: string | null;
  price: number;
  prev_close: number | null;
  change_pct: number | null;
  nav: number | null;
  /** Price against the NAV, in percent: positive is a premium, negative a discount. Null without a NAV. */
  premium_pct: number | null;
  volume: number | null;
  value: number | null;
  week52_high: number | null;
  week52_low: number | null;
  change_30d_pct: number | null;
  change_1y_pct: number | null;
  nav_date: string | null;
  as_of: string | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : null);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** What an ETF follows, from NSE's list of every ETF: stable, where the board changes daily. */
export type EtfListing = {
  symbol: string;
  isin: string;
  /** The index or metal in NSE's words for this one fund: "Nifty IT TRI". */
  underlying: string | null;
  kind: "equity" | "debt" | "commodity" | "overseas" | "hybrid" | null;
  /** The same thing spelled one way for every fund that follows it: "Nifty IT". */
  tracks: string | null;
  listed_on: string | null;
  face_value: number | null;
};

const KINDS: Record<string, NonNullable<EtfListing["kind"]>> = { EQUITY: "equity", DEBT: "debt", COMMODITY: "commodity", "GLOBAL INDICES": "overseas", HYBRID: "hybrid" };
/** NSE's groups that are not one index. */
const GROUPS: Record<string, string> = {
  gold: "Gold", silver: "Silver", "gsecs/gilt": "Government securities", bond: "Bond", "global indices": "Overseas index", "equity/debt": "Equity and debt",
  "overnight etfs and liquid etf": "Overnight and liquid",
};
const groupKey = (name: string): string => name.toLowerCase().replace(/\s+(index|etf)$/, "").replace(/^nifty(?=\d)/, "nifty ").replace(/\s+/g, " ").trim();
const spelled = (name: string): string =>
  name.replace(/^NIFTY\b/, "Nifty").replace("SENSEX", "Sensex").replace("BHARAT", "Bharat").replace(/([a-z])(\d{2,})/g, "$1 $2");
const capitals = (s: string): number => (s.match(/[A-Z]/g) ?? []).length;

/** eq_etfseclist.csv: one line for each listed ETF, with the ISIN that ties it to AMFI's record. */
export function parseEtfList(csv: string): EtfListing[] {
  const [head, ...lines] = csv.trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.trim()));
  const at = (name: string) => head.indexOf(name);
  const [symbol, underlying, listed, isin, face, kind, key] = ["Symbol", "Underlying Asset", "DateofListing", "ISINNumber", "FaceValue", "ETF Underlying", "Underlying Key"].map(at);
  if (symbol < 0 || isin < 0 || key < 0) return [];
  const rows = lines.filter((l) => /^[A-Z0-9&-]+$/.test(l[symbol] ?? "") && /^IN[A-Z0-9]{10}$/.test(l[isin] ?? ""));
  // "NIFTY IT", "Nifty IT" and "Nifty IT Index" are one index: the spelling that shouts least names it.
  const spelling = new Map<string, string>();
  for (const l of rows) {
    const name = spelled(l[key].replace(/\s+(index|etf)$/i, "").replace(/\s+/g, " "));
    const known = spelling.get(groupKey(l[key]));
    if (name && (!known || capitals(name) < capitals(known))) spelling.set(groupKey(l[key]), name);
  }
  return rows.map((l) => ({
    symbol: l[symbol], isin: l[isin], underlying: l[underlying] || null, kind: KINDS[l[kind]?.toUpperCase()] ?? null,
    tracks: GROUPS[l[key].toLowerCase()] ?? spelling.get(groupKey(l[key])) ?? null,
    listed_on: isoDate(l[listed].replace(/-(\d{2})$/, "-20$1")), face_value: num(l[face]),
  }));
}

/** Rows of /api/etf. Funds that have not traded (no price) are left out. */
export function parseEtfs(json: unknown): EtfRow[] {
  if (!isRecord(json) || !Array.isArray(json.data)) return [];
  const nav_date = isoDate(json.navDate);
  const as_of = istTimestamp(json.timestamp);
  const seen = new Map<string, EtfRow>();
  for (const r of json.data.filter(isRecord)) {
    const symbol = text(r.symbol);
    const price = num(r.ltP);
    if (!symbol || price === null || price <= 0) continue;
    const nav = num(r.nav);
    const usableNav = nav !== null && nav > 0 ? nav : null;
    seen.set(symbol, {
      symbol, price,
      underlying: text(r.assets),
      prev_close: num(r.prevClose),
      change_pct: num(r.per),
      nav: usableNav,
      premium_pct: usableNav === null ? null : round2((price / usableNav - 1) * 100),
      volume: num(r.qty),
      value: num(r.trdVal),
      week52_high: num(r.wkhi),
      week52_low: num(r.wklo),
      change_30d_pct: num(r.perChange30d),
      change_1y_pct: num(r.perChange365d),
      nav_date, as_of,
    });
  }
  return [...seen.values()];
}
