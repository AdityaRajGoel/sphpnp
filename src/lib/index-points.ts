/** How many points each member added to an index in a session, from its weight and its price change. */
import { supabase } from "@/integrations/supabase/client";

export type MemberClose = { symbol: string; close: number; prev_close: number };
export type StockPoints = { symbol: string; points: number; pct: number };
export type IndexPoints = { added: number; taken: number; rose: number; fell: number; stocks: StockPoints[] };

/** The worked-out move may differ from the published one by this share of the index, in per cent. */
const TOLERANCE_PCT = 0.1;

/**
 * Null unless the members' moves add up to the index's own. They do not when a member went ex-split or
 * ex-bonus that day, because NSE's previous close is not adjusted, or when the list and the weights differ.
 */
export function indexPoints(closes: readonly MemberClose[], weights: ReadonlyMap<string, number>, index: { close: number; prev: number }): IndexPoints | null {
  const stocks = closes.flatMap((c): StockPoints[] => {
    const weight = weights.get(c.symbol);
    if (weight === undefined || !(c.prev_close > 0) || !(c.close > 0)) return [];
    const pct = (c.close / c.prev_close - 1) * 100;
    return [{ symbol: c.symbol, pct, points: (index.prev * weight * pct) / 10_000 }];
  }).sort((a, b) => b.points - a.points);
  const sum = stocks.reduce((total, s) => total + s.points, 0);
  if (stocks.length < weights.size || Math.abs(sum - (index.close - index.prev)) > (index.prev * TOLERANCE_PCT) / 100) return null;
  const up = stocks.filter((s) => s.points > 0), down = stocks.filter((s) => s.points < 0);
  const total = (list: StockPoints[]) => list.reduce((n, s) => n + s.points, 0);
  return { added: total(up), taken: total(down), rose: up.length, fell: down.length, stocks };
}

export async function loadMemberCloses(symbols: string[], day: string): Promise<MemberClose[]> {
  const { data, error } = await supabase.from("eq_eod" as never).select("symbol,close,prev_close")
    .eq("exchange", "NSE").eq("series", "EQ").eq("trade_date", day).in("symbol", symbols).limit(200);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as MemberClose[]).map((r) => ({ symbol: r.symbol, close: Number(r.close), prev_close: Number(r.prev_close) }));
}
