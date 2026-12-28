/** REITs and InvITs: what the list and each trust's page read, and the sums they show. */
import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { PayoutRow, TrustKind } from "../../supabase/functions/_shared/nse-trusts";
import { paidShare } from "../../supabase/functions/_shared/trust-text";
import type { NavPoint } from "@/lib/sip-backtest";

export { KIND_LONG, KIND_NAME, paidShare, trustDescription, trustPath, trustTitle } from "../../supabase/functions/_shared/trust-text";
export type { PayoutRow, TrustKind };

export type Trust = {
  symbol: string; kind: TrustKind; name: string; isin: string | null; face_value: number | null; as_of: string; price: number; volume: number | null; turnover_lacs: number | null; deliv_pct: number | null; change_pct: number | null;
  high_52: number | null; low_52: number | null; first_day: string; price_1y: number | null; paid_1y: number; payouts_1y: number;
  interest_1y: number | null; dividend_1y: number | null; capital_1y: number | null; other_1y: number | null; last_ex_date: string | null; last_amount: number | null;
};

const LAKH = 1e5;
const TEXT = new Set(["symbol", "kind", "name", "isin", "as_of", "first_day", "last_ex_date"]);
const table = (name: string) => supabase.from(name as never) as unknown as ReturnType<typeof supabase.from>;
/** Postgres numerics arrive as text or numbers; the page wants numbers. */
export const trustFrom = (row: Record<string, unknown>): Trust =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, TEXT.has(k) || v === null ? v : Number(v)])) as Trust;

export const tradedValue = (t: Pick<Trust, "turnover_lacs">): number | null => (t.turnover_lacs === null ? null : t.turnover_lacs * LAKH);
export const priceChange = (t: Pick<Trust, "price" | "price_1y">): number | null => (t.price_1y ? (t.price / t.price_1y - 1) * 100 : null);
/** The year's price change with the year's payouts added, as a share of the price a year ago. Payouts are not reinvested. */
export const withPayouts = (t: Pick<Trust, "price" | "price_1y" | "paid_1y">): number | null => (t.price_1y ? ((t.price + t.paid_1y) / t.price_1y - 1) * 100 : null);

export type PayoutPart = { label: string; amount: number; share: number };
/** What the year's payouts were made of, largest first; empty when a filing did not say. */
export function payoutParts(t: Trust): PayoutPart[] {
  const parts = [["Interest", t.interest_1y], ["Dividend", t.dividend_1y], ["Capital returned", t.capital_1y], ["Other income", t.other_1y]] as const;
  if (t.paid_1y <= 0 || parts.some(([, v]) => v === null)) return [];
  return parts.flatMap(([label, v]) => (v! > 0 ? [{ label, amount: v!, share: (v! / t.paid_1y) * 100 }] : [])).sort((a, b) => b.amount - a.amount);
}

export type TrustSort = "value" | "paid" | "year" | "name";
export const TRUST_SORTS: { id: TrustSort; label: string }[] = [
  { id: "value", label: "Most traded" }, { id: "paid", label: "Paid in the year" }, { id: "year", label: "1-year price" }, { id: "name", label: "A to Z" },
];
export function arrangeTrusts(all: readonly Trust[], kind: TrustKind | "all", sort: TrustSort): Trust[] {
  const kept = all.filter((t) => kind === "all" || t.kind === kind);
  if (sort === "name") return kept.sort((a, b) => a.name.localeCompare(b.name));
  const figure = (t: Trust) => (sort === "value" ? t.turnover_lacs : sort === "paid" ? paidShare(t) : priceChange(t));
  return kept.sort((a, b) => (figure(b) ?? -Infinity) - (figure(a) ?? -Infinity));
}

export async function loadTrusts(): Promise<Trust[]> {
  const { data, error } = await table("trust_overview").select("*").order("symbol");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(trustFrom);
}

export async function loadTrustPrices(symbol: string): Promise<NavPoint[]> {
  const rows = await allPages<{ trade_date: string; close: number | string }>((from, to) => table("nse_trust_prices").select("trade_date,close").eq("symbol", symbol).order("trade_date").range(from, to) as never);
  return rows.map((r) => ({ date: r.trade_date, nav: Number(r.close) })).filter((r) => r.nav > 0);
}

export async function loadPayouts(symbol: string): Promise<PayoutRow[]> {
  const { data, error } = await table("nse_trust_payouts").select("symbol,ex_date,record_date,subject,amount,interest,dividend,capital,other").eq("symbol", symbol).order("ex_date", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const num = (v: unknown) => (v === null ? null : Number(v));
  return ((data ?? []) as unknown as PayoutRow[]).map((r) => ({ ...r, amount: Number(r.amount), interest: num(r.interest), dividend: num(r.dividend), capital: num(r.capital), other: num(r.other) }));
}

/** Payouts by calendar year, newest first: the current year is only part of one. */
export function paidByYear(rows: readonly Pick<PayoutRow, "ex_date" | "amount">[]): { year: number; amount: number; times: number }[] {
  const years = new Map<number, { amount: number; days: Set<string> }>();
  for (const r of rows) {
    const year = Number(r.ex_date.slice(0, 4));
    const seen = years.get(year) ?? { amount: 0, days: new Set<string>() };
    years.set(year, { amount: seen.amount + r.amount, days: new Set([...seen.days, r.ex_date]) });
  }
  return [...years].map(([year, y]) => ({ year, amount: y.amount, times: y.days.size })).sort((a, b) => b.year - a.year);
}
