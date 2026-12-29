/**
 * What a US-listed fund reports to its regulator about itself (form N-PORT, in the public domain):
 * how many things it holds, where and in which currency, when its bonds fall due, and the money that
 * came in and went out in each of the last three months. Pure.
 */
export type Slice = { /** A country or currency code, or a key of the bond groups below. */ key: string; pct: number };
export type FundMonth = { /** First day of the month. */ month: string; in: number; out: number };
export type FundFiling = {
  accession: string; url: string; date: string;
  /** The whole fund: some have other share classes beside the listed one. */
  assets: number; count: number; topTen: number;
  countries: Slice[]; currencies: Slice[];
  bonds: { kinds: Slice[]; due: Slice[]; coupon: number | null } | null;
  months: FundMonth[];
};
export type FilingRef = { accession: string; /** The day the figures are for, and the day it was filed. */ date: string; filed: string };

const FUND_FORM = "NPORT-P";
/** Shares, bonds and loans. The rest is cash parked overnight, collateral for lent shares, and hedges. */
const HOLDING = /^(?:EC|EP|DBT|LON|SN|ABS-.+)$/;
const BOND = /^(?:DBT|LON|SN|ABS-.+)$/;
const MOSTLY = 50, YEAR_MS = 365.25 * 86_400_000;
/** Each group reaches up to this many years; the last has no end. */
const DUE: readonly [string, number][] = [["under-1", 1], ["1-3", 3], ["3-5", 5], ["5-10", 10], ["10-20", 20], ["over-20", Infinity]];
const ISSUERS: Record<string, string> = { UST: "treasury", USGA: "agency", USGSE: "agency", MUN: "municipal", NUSS: "sovereign", CORP: "company" };
const GOVERNMENT = new Set(["UST", "USGA", "USGSE", "MUN", "NUSS"]);

const round = (n: number, places = 2): number => Number(n.toFixed(places));
const inner = (xml: string, tag: string): string | null => new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`).exec(xml)?.[1] ?? null;
const attribute = (xml: string, tag: string, name: string): string | null => new RegExp(`<${tag}\\b[^>]*\\b${name}="([^"]*)"`).exec(xml)?.[1] ?? null;
const amount = (text: string | null): number | null => { const n = text ? Number(text) : NaN; return Number.isFinite(n) ? n : null; };

/** The address of a report's data file. */
export const fundFileUrl = (cik: number, accession: string): string => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}/primary_doc.xml`;

/** Puts filings in the order they came in, so a run can go on where the last one stopped. */
export const markOf = ({ filed, accession }: FilingRef): string => `${filed} ${accession}`;

/** A filer's fund reports after a mark, oldest first. One filer can run hundreds of funds, and the list does not say which is whose. */
export function fundReports(submission: unknown, after: string): FilingRef[] {
  const recent = (submission as { filings?: { recent?: Record<string, unknown[]> } } | null)?.filings?.recent;
  const forms = recent?.form;
  if (!recent || !Array.isArray(forms)) return [];
  return forms.flatMap((form, i) => (form === FUND_FORM ? [{ accession: String(recent.accessionNumber[i]), date: String(recent.reportDate[i]), filed: String(recent.filingDate[i]) }] : []))
    .filter((r) => markOf(r) > after).sort((a, b) => (markOf(a) < markOf(b) ? -1 : 1));
}

/** Which fund a report is about, from the first lines of its file. */
export const seriesIn = (start: string): string | null => /<seriesId>\s*(S\d+)/.exec(start)?.[1] ?? null;

export type FundOf = { cik: number; /** Null for a filer that is one fund. */ series: string | null; symbol: string };
/** Which filer runs each fund, from the regulator's two lists of tickers. A fund on neither is left out. */
export function fundFilers(symbols: readonly string[], fundList: unknown, companies: ReadonlyMap<string, number>): FundOf[] {
  const rows = (fundList as { data?: unknown[][] } | null)?.data;
  const bySymbol = new Map((Array.isArray(rows) ? rows : []).map(([cik, series, , symbol]) => [String(symbol), { cik: Number(cik), series: String(series) }]));
  return symbols.flatMap((symbol) => {
    const cik = companies.get(symbol), fund = bySymbol.get(symbol) ?? (cik ? { cik, series: null } : null);
    return fund ? [{ ...fund, symbol }] : [];
  });
}

/** "N/A" and "XX" stand for a place the fund did not give. */
const countryCode = (code: string | null): string | null => (code && /^(?!XX)[A-Z]{2}$/.test(code) ? code : null);

/** What a line is. Some funds file Treasury bills under short-term cash, and shares held as receipts (as in Thailand) under other things. */
function kindOf(one: string, issuer: string): string {
  const filed = inner(one, "assetCat") ?? attribute(one, "assetConditional", "assetCat") ?? "";
  if (filed === "STIV" && GOVERNMENT.has(issuer) && inner(one, "maturityDt")) return "DBT";
  if (filed === "OTHER" && /\breceipts?\b/i.test(attribute(one, "assetConditional", "desc") ?? "")) return "EC";
  return filed;
}

type Held = { pct: number; kind: string; issuer: string; country: string | null; currency: string | null; due: string | null; rate: number | null };
function holdingsIn(xml: string): Held[] {
  return [...xml.matchAll(/<invstOrSec>([\s\S]*?)<\/invstOrSec>/g)].flatMap(([, one]) => {
    const issuer = inner(one, "issuerCat") ?? attribute(one, "issuerConditional", "issuerCat") ?? "";
    const pct = amount(inner(one, "pctVal")), kind = kindOf(one, issuer);
    if (pct === null || pct <= 0 || !HOLDING.test(kind) || inner(one, "payoffProfile") === "Short") return [];
    return [{
      pct, kind, issuer, country: countryCode(inner(one, "invCountry")),
      currency: inner(one, "curCd") ?? attribute(one, "currencyConditional", "curCd"),
      due: inner(one, "maturityDt"), rate: inner(one, "couponKind") === "Fixed" ? amount(inner(one, "annualizedRt")) : null,
    }];
  });
}

function slices(held: readonly Held[], keyOf: (h: Held) => string | null): Slice[] {
  const sums = new Map<string, number>();
  for (const h of held) { const key = keyOf(h); if (key) sums.set(key, (sums.get(key) ?? 0) + h.pct); }
  return [...sums].map(([key, pct]) => ({ key, pct: round(pct) })).filter((s) => s.pct > 0).sort((a, b) => b.pct - a.pct);
}

function bondsOf(held: readonly Held[], date: string): FundFiling["bonds"] {
  const bonds = held.filter((h) => BOND.test(h.kind));
  const share = bonds.reduce((sum, h) => sum + h.pct, 0);
  if (share < MOSTLY) return null;
  const group = (h: Held): string | null => {
    const years = h.due ? (Date.parse(h.due) - Date.parse(date)) / YEAR_MS : NaN;
    return Number.isFinite(years) ? DUE.find(([, upTo]) => years < upTo)![0] : null;
  };
  const byDue = new Map(slices(bonds, group).map((s) => [s.key, s]));
  const fixed = bonds.filter((h) => h.rate !== null), weight = fixed.reduce((sum, h) => sum + h.pct, 0);
  return {
    kinds: slices(bonds, (h) => (h.kind === "ABS-MBS" ? "mortgage" : h.kind.startsWith("ABS") ? "asset-backed" : ISSUERS[h.issuer] ?? "other")),
    due: DUE.flatMap(([key]) => byDue.get(key) ?? []),
    coupon: weight >= share / 2 ? round(fixed.reduce((sum, h) => sum + h.pct * h.rate!, 0) / weight) : null,
  };
}

/** The three months up to the report's date, oldest first. A month without a figure is left out. */
function monthsIn(xml: string, date: string): FundMonth[] {
  return [1, 2, 3].flatMap((n) => {
    const [sold, again, out] = ["sales", "reinvestment", "redemption"].map((name) => amount(attribute(xml, `mon${n}Flow`, name)));
    if (sold === null || out === null) return [];
    const day = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
    day.setUTCMonth(day.getUTCMonth() + n - 3);
    return [{ month: day.toISOString().slice(0, 10), in: Math.round(sold + (again ?? 0)), out: Math.round(out) }];
  });
}

/** Null when the report is not one of holdings with a date and a size. */
export function fundFiling(xml: string, accession: string, url: string): FundFiling | null {
  const date = inner(xml, "repPdDate"), assets = amount(inner(xml, "netAssets"));
  const held = holdingsIn(xml);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !assets || assets <= 0 || held.length === 0) return null;
  const largest = held.map((h) => h.pct).sort((a, b) => b - a).slice(0, 10);
  return {
    accession, url, date, assets: Math.round(assets), count: held.length, topTen: round(largest.reduce((sum, pct) => sum + pct, 0)),
    countries: slices(held, (h) => h.country), currencies: slices(held, (h) => h.currency),
    bonds: bondsOf(held, date), months: monthsIn(xml, date),
  };
}
