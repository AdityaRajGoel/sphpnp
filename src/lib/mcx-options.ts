/**
 * MCX commodity options, spot prices, iCOMDEX indices, the futures expiry calendar and who trades
 * (mcx_options_daily, mcx_spot_daily, mcx_index_daily, mcx_contract_calendar, mcx_traders_daily; see
 * supabase/functions/_shared/mcx-extras.ts), for the MCX sections on /commodities.
 */
import { supabase } from "@/integrations/supabase/client";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const records = (data: unknown) => (data ?? []) as Record<string, unknown>[];

// --- options ----------------------------------------------------------------

export type McxPcr = {
  symbol: string; expiry: string; trade_date: string;
  put_oi: number; call_oi: number; put_volume: number; call_volume: number; pcr: number | null;
};

/** Put/call ratio by open interest per commodity and expiry on the latest option day, busiest first. */
export async function mcxPcrBoard(): Promise<McxPcr[]> {
  const { data, error } = await table("mcx_pcr_latest").select("*");
  if (error) throw new Error(error.message);
  return records(data)
    .map((r) => ({
      symbol: String(r.symbol), expiry: String(r.expiry), trade_date: String(r.trade_date),
      put_oi: Number(r.put_oi) || 0, call_oi: Number(r.call_oi) || 0,
      put_volume: Number(r.put_volume) || 0, call_volume: Number(r.call_volume) || 0, pcr: num(r.pcr),
    }))
    .filter((r) => r.put_oi + r.call_oi > 0)
    .sort((a, b) => b.put_oi + b.call_oi - (a.put_oi + a.call_oi));
}

export type McxOptionRow = { strike: number; option_type: "CE" | "PE"; close: number; volume: number; oi: number };
export type ChainSide = { close: number; volume: number; oi: number; oiChange: number | null };
export type ChainRow = { strike: number; call: ChainSide | null; put: ChainSide | null };
export type McxChain = { tradeDate: string; prevDate: string | null; rows: ChainRow[] };

const toOption = (r: Record<string, unknown>): McxOptionRow => ({
  strike: Number(r.strike), option_type: r.option_type === "PE" ? "PE" : "CE",
  close: Number(r.close), volume: Number(r.volume) || 0, oi: Number(r.oi) || 0,
});

async function optionDay(symbol: string, expiry: string, tradeDate: string): Promise<McxOptionRow[]> {
  const { data, error } = await table("mcx_options_daily").select("strike,option_type,close,volume,oi")
    .eq("symbol", symbol).eq("expiry", expiry).eq("trade_date", tradeDate).order("strike").limit(1000);
  if (error) throw new Error(error.message);
  return records(data).map(toOption);
}

/** One expiry's chain on `tradeDate`, with each side's open-interest change against the trading day before. */
export async function mcxOptionChain(symbol: string, expiry: string, tradeDate: string): Promise<McxChain> {
  const prev = await table("mcx_options_daily").select("trade_date").eq("symbol", symbol).eq("expiry", expiry)
    .lt("trade_date", tradeDate).order("trade_date", { ascending: false }).limit(1);
  if (prev.error) throw new Error(prev.error.message);
  const prevDate = records(prev.data)[0] ? String(records(prev.data)[0].trade_date) : null;
  const [today, before] = await Promise.all([optionDay(symbol, expiry, tradeDate), prevDate ? optionDay(symbol, expiry, prevDate) : Promise.resolve([])]);
  return { tradeDate, prevDate, rows: buildChain(today, prevDate ? before : null) };
}

/** Strikes side by side; open-interest change is null without a previous day (or when the strike was not listed then). */
export function buildChain(today: McxOptionRow[], before: McxOptionRow[] | null): ChainRow[] {
  const prevOi = new Map((before ?? []).map((r) => [`${r.strike}|${r.option_type}`, r.oi]));
  const byStrike = new Map<number, ChainRow>();
  for (const r of today) {
    const row = byStrike.get(r.strike) ?? { strike: r.strike, call: null, put: null };
    const was = prevOi.get(`${r.strike}|${r.option_type}`);
    const side: ChainSide = { close: r.close, volume: r.volume, oi: r.oi, oiChange: before === null ? null : r.oi - (was ?? 0) };
    byStrike.set(r.strike, r.option_type === "CE" ? { ...row, call: side } : { ...row, put: side });
  }
  return [...byStrike.values()].sort((a, b) => a.strike - b.strike);
}

/** The strike at which option writers would pay out least at expiry (calls and puts by open interest). */
export function maxPain(chain: ChainRow[]): number | null {
  let best: { strike: number; pain: number } | null = null;
  for (const { strike: settle } of chain) {
    const pain = chain.reduce((sum, r) => sum + (r.call ? Math.max(0, settle - r.strike) * r.call.oi : 0) + (r.put ? Math.max(0, r.strike - settle) * r.put.oi : 0), 0);
    if (best === null || pain < best.pain) best = { strike: settle, pain };
  }
  return best?.strike ?? null;
}

/** The `each` strikes either side of the strike nearest `reference`; the whole chain when `each` is 0 or there is no reference. */
export function strikeWindow(chain: ChainRow[], reference: number | null, each: number): ChainRow[] {
  if (each <= 0 || reference === null || chain.length === 0) return chain;
  let at = 0;
  chain.forEach((r, i) => { if (Math.abs(r.strike - reference) < Math.abs(chain[at].strike - reference)) at = i; });
  return chain.slice(Math.max(0, at - each), at + each + 1);
}

/** Total futures open interest and volume per day, oldest first (all contracts of one commodity). */
export async function mcxOiSeries(symbol: string, since = "2012-01-01"): Promise<{ date: string; oi: number; volume: number }[]> {
  const { data, error } = await supabase.rpc("mcx_oi_series" as never, { p_symbol: symbol, p_since: since } as never);
  if (error) throw new Error(error.message);
  return ((data ?? []) as [string, number, number][]).map(([date, oi, volume]) => ({ date, oi: Number(oi), volume: Number(volume) }));
}

// --- spot, indices, calendar --------------------------------------------------

export type McxSpotPrice = { symbol: string; location: string; unit: string; price: number; change_pct: number | null; quoted_at: string };

/** Each commodity's latest spot reading at each polling centre, in MCX's order. */
export async function mcxSpotBoard(): Promise<McxSpotPrice[]> {
  const { data, error } = await table("mcx_spot_daily").select("*").order("trade_date", { ascending: false }).order("symbol").limit(120);
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  const out: McxSpotPrice[] = [];
  for (const r of records(data)) {
    const key = `${r.symbol}|${r.location}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ symbol: String(r.symbol), location: String(r.location), unit: String(r.unit ?? ""), price: Number(r.price), change_pct: num(r.change_pct), quoted_at: String(r.quoted_at) });
  }
  return out.sort((a, b) => a.symbol.localeCompare(b.symbol));
}

export type McxIndexLevel = { code: string; name: string; trade_date: string; ltp: number; prev_close: number | null; net_change: number | null; change_pct: number | null };

/** The iCOMDEX family on its latest day. */
export async function mcxIndexBoard(): Promise<McxIndexLevel[]> {
  const { data, error } = await table("mcx_index_daily").select("*").order("trade_date", { ascending: false }).limit(24);
  if (error) throw new Error(error.message);
  const rows = records(data);
  const day = rows[0] ? String(rows[0].trade_date) : "";
  return rows.filter((r) => String(r.trade_date) === day).map((r) => ({
    code: String(r.code), name: String(r.name), trade_date: day, ltp: Number(r.ltp), prev_close: num(r.prev_close), net_change: num(r.net_change), change_pct: num(r.change_pct),
  }));
}

export type McxExpiry = { symbol: string; expiry: string; tender_from: string | null; tender_to: string | null };

/** Each commodity's next futures expiry on or after `today` (YYYY-MM-DD) with its tender window. */
export async function mcxNextExpiries(today: string): Promise<McxExpiry[]> {
  const { data, error } = await table("mcx_contract_calendar").select("symbol,expiry,tender_from,tender_to").gte("expiry", today).order("expiry").limit(600);
  if (error) throw new Error(error.message);
  const next = new Map<string, McxExpiry>();
  for (const r of records(data)) {
    const symbol = String(r.symbol);
    if (!next.has(symbol)) next.set(symbol, { symbol, expiry: String(r.expiry), tender_from: r.tender_from ? String(r.tender_from) : null, tender_to: r.tender_to ? String(r.tender_to) : null });
  }
  return [...next.values()].sort((a, b) => a.expiry.localeCompare(b.expiry) || a.symbol.localeCompare(b.symbol));
}

/** Whole calendar days from `from` to `to` (both YYYY-MM-DD). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

// --- who trades --------------------------------------------------------------

export type McxTraderRow = { trade_date: string; symbol: string; value_crore: number; own_pct: number; client_pct: number; algo_pct: number };

/** The latest day's split of each commodity's trading, largest first. */
export async function mcxTraders(): Promise<McxTraderRow[]> {
  const { data, error } = await table("mcx_traders_daily").select("trade_date,symbol,value_crore,own_pct,client_pct,algo_pct")
    .order("trade_date", { ascending: false }).order("value_crore", { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  const rows = records(data).map((r) => ({
    trade_date: String(r.trade_date), symbol: String(r.symbol), value_crore: Number(r.value_crore),
    own_pct: Number(r.own_pct), client_pct: Number(r.client_pct), algo_pct: Number(r.algo_pct),
  }));
  return rows.filter((r) => r.trade_date === rows[0].trade_date);
}
