import { supabase } from "@/integrations/supabase/client";
import { istToday } from "@/lib/market-data";
import type { BondKind } from "../../supabase/functions/_shared/nse-bonds";

/** Reads for the bonds listed on NSE (migration 20261229110000, sync-market-data "bonds"). */

type LastTrade = { price: number | null; prev_close: number | null; change_pct: number | null; volume: number | null; value: number | null; traded_on: string | null };
export type BondRow = LastTrade & {
  isin: string; symbol: string; kind: BondKind; issuer: string; coupon: number | null; face_value: number | null; paid_up: number | null;
  listed_on: string | null; matures_on: string | null; outstanding: number | null;
};
export type GoldBondRow = LastTrade & {
  symbol: string; matures_month: string | null; issue_price: number | null; week52_high: number | null; week52_low: number | null; change_1y_pct: number | null;
};
export type BondSummary = { kind: BondKind; listed: number; traded_on: string | null; traded: number; value: number | null; outstanding: number | null };

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const COLUMNS = "isin,symbol,kind,issuer,coupon,face_value,paid_up,listed_on,matures_on,outstanding,price,prev_close,change_pct,volume,value,traded_on";
const GOLD_COLUMNS = "symbol,matures_month,issue_price,week52_high,week52_low,change_1y_pct,price,prev_close,change_pct,volume,value,traded_on";

const NUMERIC = ["coupon", "face_value", "paid_up", "outstanding", "price", "prev_close", "change_pct", "volume", "value", "issue_price", "week52_high", "week52_low", "change_1y_pct"];
/** Postgres sends numeric columns as text when they are long. */
export const withNumbers = <T,>(row: object): T => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, NUMERIC.includes(k) && v !== null ? Number(v) : v])) as T;

export async function fetchBondSummary(): Promise<BondSummary[]> {
  const { data, error } = await table("nse_bond_summary").select("kind,listed,traded_on,traded,value,outstanding");
  if (error) throw new Error(error.message);
  return ((data ?? []) as object[]).map((r) => withNumbers<BondSummary>(r));
}

export type BondSort = "traded" | "matures" | "coupon";
export const BOND_SORTS: readonly { id: BondSort; label: string }[] = [{ id: "traded", label: "Latest trades" }, { id: "matures", label: "Repaid soonest" }, { id: "coupon", label: "Highest coupon" }];
export type BondQuery = { kind: BondKind; term: string; tradedOnly: boolean; sort: BondSort; limit: number };

/** Characters PostgREST reads as part of the filter itself, not of the word searched for. */
export const searchWord = (term: string): string => term.replace(/[,()*%\\"]/g, " ").replace(/\s+/g, " ").trim();

export async function fetchBonds({ kind, term, tradedOnly, sort, limit }: BondQuery): Promise<{ rows: BondRow[]; total: number }> {
  let query = table("nse_bonds").select(COLUMNS, { count: "exact" }).eq("kind", kind)
    // NSE's list keeps a bond for some days after it has been repaid.
    .or(`matures_on.is.null,matures_on.gte.${istToday()}`);
  const word = searchWord(term);
  if (word) query = query.or(`issuer.ilike.%${word}%,symbol.ilike.%${word}%`);
  if (tradedOnly) query = query.not("traded_on", "is", null);
  if (sort === "matures") query = query.order("matures_on", { ascending: true, nullsFirst: false });
  else if (sort === "coupon") query = query.order("coupon", { ascending: false, nullsFirst: false });
  else query = query.order("traded_on", { ascending: false, nullsFirst: false }).order("value", { ascending: false, nullsFirst: false });
  const { data, error, count } = await query.order("isin").range(0, limit - 1);
  if (error) throw new Error(error.message);
  return { rows: ((data ?? []) as object[]).map((r) => withNumbers<BondRow>(r)), total: count ?? 0 };
}

export async function fetchGoldBonds(): Promise<GoldBondRow[]> {
  const { data, error } = await table("nse_gold_bonds").select(GOLD_COLUMNS).order("matures_month", { ascending: true }).order("symbol");
  if (error) throw new Error(error.message);
  return ((data ?? []) as object[]).map((r) => withNumbers<GoldBondRow>(r));
}

const DAY_MS = 86_400_000;
const HALF_YEAR_DAYS = 180;
/** A trade of one or two bonds can be far from the market, so its yield would mislead. */
const MIN_FACE_FOR_YIELD = 10_000;
const MIN_DAYS_FOR_YIELD = 30;

const parts = (iso: string) => iso.slice(0, 10).split("-").map(Number) as [number, number, number];
const iso = (y: number, month: number, d: number) => {
  const year = y + Math.floor((month - 1) / 12); const m = ((month - 1) % 12 + 12) % 12;
  return new Date(Date.UTC(year, m, Math.min(d, new Date(Date.UTC(year, m + 1, 0)).getUTCDate()))).toISOString().slice(0, 10);
};
/** Days between two dates when every month has 30, which is how Indian government bonds count interest. */
const days360 = (from: string, to: string): number => {
  const [y1, m1, d1] = parts(from); const [y2, m2, d2] = parts(to);
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (Math.min(d2, 30) - Math.min(d1, 30));
};
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** The price that gives a yearly yield, per ₹100, interest since the last payment included. */
function priceAt(yearly: number, coupon: number, firstPeriod: number, payments: number): number {
  const rate = 1 + yearly / 200;
  let price = 100 / rate ** (firstPeriod + payments - 1);
  for (let k = 0; k < payments; k++) price += coupon / 2 / rate ** (firstPeriod + k);
  return price;
}

/**
 * The yearly return, compounded twice a year, from buying at `price` (per ₹100, interest included) on `on`
 * and holding to the end. Interest is taken as paid twice a year on the day and month the bond matures.
 */
export function yieldToMaturity(price: number, coupon: number, maturesOn: string, on: string): number | null {
  if (!(price > 0) || coupon < 0 || daysBetween(on, maturesOn) <= 0) return null;
  const [y, m, d] = parts(maturesOn);
  let payments = 1;
  while (iso(y, m - 6 * payments, d) > on) payments += 1;
  const firstPeriod = days360(on, iso(y, m - 6 * (payments - 1), d)) / HALF_YEAR_DAYS;
  let low = -50; let high = 100;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (priceAt(mid, coupon, firstPeriod, payments) > price) low = mid; else high = mid;
  }
  return Math.abs(high) > 99 || low < -49 ? null : (low + high) / 2;
}

/** A treasury bill's yearly return: the gain to ₹100, scaled to 365 days. */
export const billYield = (price: number, maturesOn: string, on: string): number | null => {
  const days = daysBetween(on, maturesOn);
  return price > 0 && days > 0 ? ((100 - price) / price) * (365 / days) * 100 : null;
};

/** The yield at a bond's last trade, or null where it would not mean much: company bonds, tiny trades, the last month. */
export function bondYield(b: BondRow): number | null {
  if (b.kind === "company" || b.price === null || !b.traded_on || !b.matures_on || b.face_value === null) return null;
  if ((b.volume ?? 0) * b.face_value < MIN_FACE_FOR_YIELD || daysBetween(b.traded_on, b.matures_on) < MIN_DAYS_FOR_YIELD) return null;
  const per100 = (b.price / b.face_value) * 100;
  if (b.kind === "treasury_bill") return billYield(per100, b.matures_on, b.traded_on);
  return b.coupon === null || b.coupon === 0 ? null : yieldToMaturity(per100, b.coupon, b.matures_on, b.traded_on);
}

/** What was paid for each ₹100 still owed, so bonds of ₹1,000 and ₹1 lakh can be read side by side. */
export const per100 = (b: Pick<BondRow, "price" | "paid_up" | "face_value">): number | null => {
  const owed = b.paid_up ?? b.face_value;
  return b.price === null || !owed ? null : (b.price / owed) * 100;
};

/** The year in "706GS2046", for the few old bonds whose full date NSE's file leaves out. */
export const maturityYear = (b: Pick<BondRow, "symbol" | "matures_on">): string | null => b.matures_on?.slice(0, 4) ?? /G[SR](20\d{2})/.exec(b.symbol)?.[1] ?? null;

/** "8 years 11 months", "5 months", "12 days". */
export function timeLeft(maturesOn: string, today: string): string | null {
  const days = daysBetween(today, maturesOn);
  if (days < 0) return null;
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days < 60) return count(days, "day");
  const months = Math.floor(days / 30.4375);
  const years = Math.floor(months / 12); const rest = months % 12;
  return [years ? count(years, "year") : "", rest ? count(rest, "month") : ""].filter(Boolean).join(" ");
}

/** "Government of India 6.67% 2035", "REC Limited 8.01% 2028". */
export function bondName(b: Pick<BondRow, "issuer" | "coupon" | "symbol" | "matures_on" | "kind">): string {
  if (b.kind === "treasury_bill") return `${/^\d+/.exec(b.symbol)?.[0] ?? ""}-day treasury bill`.replace(/^-day t/, "T");
  const coupon = b.coupon ? `${b.coupon.toFixed(2)}%` : null;
  return [b.issuer, coupon, maturityYear(b)].filter(Boolean).join(" ");
}

/** What sets a government security apart from an ordinary bond, read from its name on NSE. */
export function bondNote(b: Pick<BondRow, "symbol" | "kind">): string | null {
  if (b.kind !== "government") return null;
  if (/GR20\d{2}/.test(b.symbol)) return "Green bond";
  const strip = /^GS\d{6}([CP])$/.exec(b.symbol)?.[1];
  return strip ? (strip === "C" ? "Strip: one interest payment" : "Strip: the final repayment") : null;
}

const LAKH = 1e5;
const CRORE = 1e7;
const LAKH_CRORE = 1e12;
/** Rupees in the unit that keeps them short: "₹9,435", "₹73.97 L", "₹1.10 Cr", "₹119.03 L Cr". */
export function rupees(v: number | null): string {
  if (v === null) return "—";
  if (v >= LAKH_CRORE) return `₹${(v / LAKH_CRORE).toFixed(2)} L Cr`;
  if (v >= CRORE) return `₹${(v / CRORE).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  if (v >= LAKH) return `₹${(v / LAKH).toFixed(2)} L`;
  return `₹${Math.round(v).toLocaleString("en-IN")}`;
}

/** Gold bonds pay 2.5% a year on the price they were issued at, whatever they trade at. */
const GOLD_COUPON = 2.5;
export const goldInterest = (b: Pick<GoldBondRow, "price" | "issue_price">): number | null =>
  b.price && b.issue_price ? (GOLD_COUPON * b.issue_price) / b.price : null;
