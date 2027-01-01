import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * Reads for /markets/currency, /markets/volatility and /markets/delivery: the tables
 * sync-market-data fills from NSE's currency-derivatives bhavcopy and FOVOLT file
 * (migration 20261212100000), and the delivery columns of eq_eod.
 */

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export type CdFutureRow = {
  trade_date: string; symbol: string; expiry: string; close: number | null; prev_close: number | null; settle: number | null;
  underlying: number | null; oi: number; oi_change: number; volume: number; turnover_lakh: number; trades: number;
};
export type CdOptionRow = { trade_date: string; symbol: string; call_oi: number; put_oi: number; call_volume: number; put_volume: number; pcr: number | null };
export type VolRow = { trade_date: string; symbol: string; close: number | null; daily_vol: number; annual_vol: number };
export type DeliveryRow = { symbol: string; trade_date: string; close: number | null; volume: number | null; turnover_lacs: number | null; deliv_qty: number | null; deliv_pct: number | null };

/** Indices in NSE's volatility file; every other symbol is an F&O stock. */
export const VOL_INDICES = ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "NIFTYNXT50", "BANKEX", "SENSEX"] as const;
export const isVolIndex = (symbol: string) => (VOL_INDICES as readonly string[]).includes(symbol) || symbol === "NIFTYFPI" || symbol === "SENSEX50";

const CD_DAYS = 45;

/** The last ~45 days of currency futures and options (a few hundred rows). */
export async function currencyDerivatives(): Promise<{ futures: CdFutureRow[]; options: CdOptionRow[] }> {
  const since = new Date(Date.now() - CD_DAYS * 86_400_000).toISOString().slice(0, 10);
  const [f, o] = await Promise.all([
    allPages<CdFutureRow>((from, to) => table("cd_futures_daily").select("*").gte("trade_date", since).order("trade_date").order("symbol").order("expiry").range(from, to) as never),
    allPages<CdOptionRow>((from, to) => table("cd_options_daily").select("*").gte("trade_date", since).order("trade_date").order("symbol").range(from, to) as never),
  ]);
  return {
    futures: f.map((r) => ({ ...r, close: n(r.close), prev_close: n(r.prev_close), settle: n(r.settle), underlying: n(r.underlying), oi: Number(r.oi), oi_change: Number(r.oi_change), volume: Number(r.volume), turnover_lakh: Number(r.turnover_lakh), trades: Number(r.trades) })),
    options: o.map((r) => ({ ...r, call_oi: Number(r.call_oi), put_oi: Number(r.put_oi), call_volume: Number(r.call_volume), put_volume: Number(r.put_volume), pcr: n(r.pcr) })),
  };
}

const toVol = (r: VolRow): VolRow => ({ ...r, close: n(r.close), daily_vol: Number(r.daily_vol), annual_vol: Number(r.annual_vol) });

/** Every underlying on the newest day NSE published (about 230 rows), and the last `days` days of the indices (about 8 a day). */
export async function volatilityBoard(days: number): Promise<{ today: VolRow[]; indices: VolRow[] }> {
  const newest = await table("fo_volatility_daily").select("trade_date").order("trade_date", { ascending: false }).limit(1);
  if (newest.error) throw new Error(newest.error.message);
  const date = ((newest.data ?? [])[0] as { trade_date: string } | undefined)?.trade_date;
  if (!date) return { today: [], indices: [] };
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const [today, indices] = await Promise.all([
    allPages<VolRow>((from, to) => table("fo_volatility_daily").select("*").eq("trade_date", date).order("symbol").range(from, to) as never),
    table("fo_volatility_daily").select("*").in("symbol", [...VOL_INDICES]).gte("trade_date", since).order("trade_date").limit(1000),
  ]);
  if (indices.error) throw new Error(indices.error.message);
  return { today: today.map(toVol), indices: ((indices.data ?? []) as unknown as VolRow[]).map(toVol) };
}

const DELIVERY_COLUMNS = "symbol,trade_date,close,volume,turnover_lacs,deliv_qty,deliv_pct";
const NSE_EQ = (q: ReturnType<typeof table>) => (q.select(DELIVERY_COLUMNS) as never as ReturnType<ReturnType<typeof table>["select"]>).eq("exchange", "NSE").eq("series", "EQ");
const toDelivery = (r: DeliveryRow): DeliveryRow => ({ ...r, close: n(r.close), volume: n(r.volume), turnover_lacs: n(r.turnover_lacs), deliv_qty: n(r.deliv_qty), deliv_pct: n(r.deliv_pct) });

/** The newest trading date in eq_eod. */
export async function latestEodDate(): Promise<string | null> {
  const { data, error } = await table("eq_eod").select("trade_date").eq("exchange", "NSE").eq("series", "EQ").order("trade_date", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as { trade_date: string } | undefined)?.trade_date ?? null;
}

/** The day's most traded stocks by value, and the highest delivery % among stocks that traded at least `minLacs` lakh. */
export async function deliveryBoard(date: string, minLacs: number): Promise<{ active: DeliveryRow[]; delivery: DeliveryRow[] }> {
  const day = () => NSE_EQ(table("eq_eod")).eq("trade_date", date);
  const [a, d] = await Promise.all([
    day().order("turnover_lacs", { ascending: false, nullsFirst: false }).limit(50),
    day().gte("turnover_lacs", minLacs).not("deliv_pct", "is", null).order("deliv_pct", { ascending: false }).limit(50),
  ]);
  for (const r of [a, d]) if (r.error) throw new Error(r.error.message);
  return { active: ((a.data ?? []) as unknown as DeliveryRow[]).map(toDelivery), delivery: ((d.data ?? []) as unknown as DeliveryRow[]).map(toDelivery) };
}

/** Every stock that traded at least `minLacs` lakh on the day, by value: what a size or segment filter picks its top 50 from. */
export async function deliveryUniverse(date: string, minLacs: number): Promise<DeliveryRow[]> {
  const data = await allPages<DeliveryRow>((from, to) => NSE_EQ(table("eq_eod")).eq("trade_date", date).gte("turnover_lacs", minLacs)
    .order("turnover_lacs", { ascending: false }).order("symbol").range(from, to) as never);
  return data.map(toDelivery);
}

/** One stock's last `days` sessions of delivery %, oldest first. */
export async function deliveryHistory(symbol: string, days = 90): Promise<DeliveryRow[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await NSE_EQ(table("eq_eod")).eq("symbol", symbol).gte("trade_date", since).order("trade_date");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as DeliveryRow[]).map(toDelivery);
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** Per-pair view of the futures table: the newest day's contracts, and a continuous near-month price series. */
export function latestDay<T extends { trade_date: string }>(rows: T[]): { date: string | null; rows: T[] } {
  const date = rows.reduce<string | null>((m, r) => (m === null || r.trade_date > m ? r.trade_date : m), null);
  return { date, rows: date ? rows.filter((r) => r.trade_date === date) : [] };
}

/** For each day, the contract with the most open interest (the one traders actually use), as {date, close, oi}. */
export function mainContractSeries(futures: CdFutureRow[], symbol: string): { x: string; close: number | null; oi: number; totalOi: number }[] {
  const byDay = new Map<string, CdFutureRow[]>();
  for (const f of futures) if (f.symbol === symbol) byDay.set(f.trade_date, [...(byDay.get(f.trade_date) ?? []), f]);
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([x, rows]) => {
    const main = rows.reduce((best, r) => (r.oi > best.oi ? r : best));
    return { x, close: main.close, oi: main.oi, totalOi: rows.reduce((s, r) => s + r.oi, 0) };
  });
}

export const changePct = (now: number | null, before: number | null) => (now === null || before === null || before === 0 ? null : (now / before - 1) * 100);

/** Annualised volatility as a percentage with one decimal. */
export const volPct = (fraction: number | null) => (fraction === null ? "—" : `${(fraction * 100).toFixed(1)}%`);

/** Rank of `value` among `all` as 0-100 (share of values at or below it). */
export const percentRank = (value: number, all: number[]) => (all.length === 0 ? null : Math.round((all.filter((v) => v <= value).length / all.length) * 100));
