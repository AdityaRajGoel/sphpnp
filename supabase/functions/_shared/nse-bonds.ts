// NSE's bond lists, captured 2026-12-28 (src/test/fixtures/nse-bonds/):
//
//   content/equities/DEBT.csv            every listed bond with issuer, coupon and redemption date. The header is one
//                                        name short: the last cell of a row is its ISIN. No interest dates.
//   /api/liveBonds-traded-on-cm?type=gsec   government, treasury bill and state bonds with the day's trades
//   /api/liveBonds-traded-on-cm?type=bonds  company bonds with the day's trades
//   /api/sovereign-gold-bonds               gold bonds, rupees a gram; `maturityDate` is a broken piece of the symbol
//
// A price is what was paid, so it carries the interest built up since the last payment. A bond that did not
// trade still shows an old price without its date, so only the day's traded ones have a price here. The
// lists also carry a credit rating, but it is the one from the listing day and can be years old: left out.
//
// Pure: no fetch, no Deno APIs.

import { csvRows, isoDate, num } from "./market-files.ts";

export type BondKind = "government" | "treasury_bill" | "state" | "company";
export type Bond = {
  isin: string; symbol: string; series: string; kind: BondKind; issuer: string;
  /** Percent a year. Null for treasury bills and strips, which pay no interest; 0 where a company bond says so. */
  coupon: number | null;
  face_value: number | null;
  /** What is left of the face value where part was paid back. */
  paid_up: number | null;
  listed_on: string | null;
  matures_on: string | null;
  /** Rupees outstanding, for government and state bonds. */
  outstanding: number | null;
};
export type BondTrade = { code: string; trade_date: string; price: number; prev_close: number | null; change_pct: number | null; volume: number; value: number | null };
export type GoldBond = {
  symbol: string; matures_month: string | null; issue_price: number | null;
  week52_high: number | null; week52_low: number | null; change_30d_pct: number | null; change_1y_pct: number | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const dataOf = (raw: unknown): Record<string, unknown>[] => (isRecord(raw) && Array.isArray(raw.data) ? raw.data.filter(isRecord) : []);
const positive = (v: unknown): number | null => { const n = num(v); return n !== null && n > 0 ? n : null; };

/** Social-stock-exchange donations are on the same list, but they repay nothing. */
const isDonation = (isin: string) => isin.startsWith("INS");
const ISIN = /^IN[A-Z0-9]{10}$/;

const STATE_NAMES: Record<string, string> = {
  Tamilnadu: "Tamil Nadu", Chattisgarh: "Chhattisgarh", Orissa: "Odisha", Uttaranchal: "Uttarakhand", Puducherry: "Puducherry", "Jammu & Kashmir": "Jammu and Kashmir",
};

/** "GOVERNMENT OF INDIA" and "Tamilnadu State" as a reader writes them; company names stay as filed. */
export function issuerName(raw: string, kind: BondKind): string {
  const name = raw.replace(/\s+/g, " ").trim();
  if (kind === "company") return name;
  if (/^government of india$/i.test(name)) return "Government of India";
  const place = name.replace(/\s*-?\s*(union territory|state)$/i, "").toLowerCase().replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
  return STATE_NAMES[place] ?? place;
}

export function bondKind(series: string, issuer: string): BondKind {
  if (series === "TB") return "treasury_bill";
  if (series === "SG") return "state";
  if (series === "GS") return /government of india/i.test(issuer) || !/(state|territory)$/i.test(issuer.trim()) ? "government" : "state";
  return "company";
}

/** "706GS2046" pays 7.06%: the bonds missing from DEBT.csv have their coupon only in the name. */
export function couponFromSymbol(symbol: string): number | null {
  const digits = /^(\d{2,4})G[SR]\d{4}[A-Z]?$/.exec(symbol)?.[1];
  if (!digits) return null;
  const whole = digits.startsWith("1") && digits.length > 3 ? 2 : 1;
  return Number(`${digits.slice(0, whole)}.${digits.slice(whole)}`);
}

export function parseDebtList(csv: string): Bond[] {
  const [header, ...rows] = csvRows(csv);
  if (!header || header[0] !== "SYMBOL") return [];
  const at = (name: string) => header.indexOf(name);
  const col = { issuer: at("NAME OF COMPANY"), series: at("SERIES"), face: at("FACE VALUE"), paid: at("PAID UP VALUE"), rate: at("IP RATE"), listed: at("DATE OF LISTING"), matures: at("REDEMPTION DATE") };
  if (Object.values(col).some((i) => i === -1)) return [];
  const bonds = rows.flatMap((c): Bond[] => {
    const isin = c[c.length - 1];
    if (!ISIN.test(isin) || isDonation(isin) || !c[0]) return [];
    const kind = bondKind(c[col.series], c[col.issuer]);
    return [{
      isin, symbol: c[0], series: c[col.series], kind, issuer: issuerName(c[col.issuer], kind), coupon: num(c[col.rate]),
      face_value: positive(c[col.face]), paid_up: positive(c[col.paid]), listed_on: isoDate(c[col.listed]), matures_on: isoDate(c[col.matures]), outstanding: null,
    }];
  });
  return [...new Map(bonds.map((b) => [b.isin, b])).values()];
}

/** The live government list: the amount outstanding for each bond, and the older bonds DEBT.csv leaves out. */
export function withGovernmentList(bonds: readonly Bond[], raw: unknown): Bond[] {
  const byIsin = new Map(bonds.map((b) => [b.isin, b]));
  for (const r of dataOf(raw)) {
    const isin = text(r.isinCode); const symbol = text(r.symbol); const series = text(r.series); const issuer = text(r.companyName);
    if (!ISIN.test(isin) || !symbol || !issuer) continue;
    const face = positive(r.faceValue); const size = positive(r.issuedSize);
    const outstanding = face !== null && size !== null ? face * size : null;
    const known = byIsin.get(isin);
    const kind = bondKind(series, issuer);
    byIsin.set(isin, known ? { ...known, outstanding } : {
      isin, symbol, series, kind, issuer: issuerName(issuer, kind), coupon: couponFromSymbol(symbol), face_value: face, paid_up: face, listed_on: null, matures_on: null, outstanding,
    });
  }
  return [...byIsin.values()];
}

const trade = (code: string, trade_date: string, r: { price: unknown; prev: unknown; pct: unknown; volume: unknown; value: unknown }): BondTrade[] => {
  const price = positive(r.price); const volume = positive(r.volume);
  return code && price !== null && volume !== null ? [{ code, trade_date, price, prev_close: positive(r.prev), change_pct: num(r.pct), volume, value: positive(r.value) }] : [];
};

/** The day's trades in government, treasury bill and state bonds. */
export function parseGovernmentTrades(raw: unknown): BondTrade[] {
  const day = isRecord(raw) ? isoDate(raw.timestamp) : null;
  return day ? dataOf(raw).flatMap((r) => trade(text(r.isinCode), day, { price: r.lastPrice, prev: r.previousClose, pct: r.pChange, volume: r.totalTradedVolumecsv, value: r.totalTradedValuecsv })) : [];
}

/** The day's trades in company bonds, whose list names the previous close "close". */
export function parseCompanyTrades(raw: unknown): BondTrade[] {
  const day = isRecord(raw) ? isoDate(raw.timeStamp ?? raw.timestamp) : null;
  return day ? dataOf(raw).flatMap((r) => trade(text(r.isin), day, { price: r.ltP, prev: r.close, pct: r.per, volume: r.qtycsv, value: r.trdValcsv })) : [];
}

const MONTH_CODES: Record<string, number> = {
  JAN: 1, J: 1, FEB: 2, MAR: 3, MR: 3, APR: 4, MAY: 5, JUN: 6, JU: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, OC: 10, NOV: 11, NV: 11, N: 11, DEC: 12, DE: 12, DC: 12, D: 12,
};

/** "SGBSEP31II" matures in September 2031. The list's own maturity field is unusable, so the month comes from the name. */
export function goldBondMonth(symbol: string): string | null {
  const m = /^SGB([A-Z]{1,3})(\d{2})[IVX]*$/.exec(symbol);
  const month = m ? MONTH_CODES[m[1]] : undefined;
  return m && month ? `20${m[2]}-${String(month).padStart(2, "0")}-01` : null;
}

export function parseGoldBonds(raw: unknown): { bonds: GoldBond[]; trades: BondTrade[] } {
  const day = isRecord(raw) ? isoDate(raw.timestamp) : null;
  const rows = dataOf(raw).filter((r) => /^SGB/.test(text(r.symbol)));
  return {
    bonds: rows.map((r) => ({
      symbol: text(r.symbol), matures_month: goldBondMonth(text(r.symbol)), issue_price: positive(r.issue_price),
      week52_high: positive(r.wkhi), week52_low: positive(r.wklo), change_30d_pct: num(r.perChange30d), change_1y_pct: num(r.perChange365d),
    })),
    trades: day ? rows.flatMap((r) => trade(text(r.symbol), day, { price: r.ltP, prev: r.prevClose, pct: r.per, volume: r.qty, value: r.trdVal })) : [],
  };
}

/** What a bond's own row keeps of its latest trade. */
export const lastTrade = (t: BondTrade) => ({ price: t.price, prev_close: t.prev_close, change_pct: t.change_pct, volume: t.volume, value: t.value, traded_on: t.trade_date });
