/** Price changes over more than a day, from the stock_period_returns view (migration 20270101100000). */
import { supabase } from "@/integrations/supabase/client";
import { pickMovers, tradedValueCr, type MoverList } from "@/lib/home-movers";
import { TOP_ROWS, inIndex, type ListFilter, type MoverPool } from "@/lib/mover-filters";
import type { Mover } from "@/lib/market-data";
import type { Period } from "@/lib/periods";
import { allPages } from "../../supabase/functions/_shared/paging";

export type PeriodChange = { symbol: string; trade_date: string; close: number; pct: number };

/** Every stock with a change over the period. A stock whose change we cannot work out is not in the list. */
export function loadPeriodChanges(period: Exclude<Period, "1d">): Promise<PeriodChange[]> {
  const column = `change_${period}`;
  return allPages<PeriodChange>((from, to) =>
    (supabase.from("stock_period_returns" as never) as ReturnType<typeof supabase.from>)
      .select(`symbol,trade_date,close,pct:${column}`).not(column, "is", null).order("symbol").range(from, to) as never);
}

/** The top of the gainers or losers over a period, inside the filter. */
export function rankPeriod(pool: MoverPool, changes: readonly PeriodChange[], list: Exclude<MoverList, "active">, f: ListFilter): Mover[] {
  const known = new Map(pool.rows.map((r) => [r.symbol, r]));
  const rows = changes.flatMap((c) => {
    const r = known.get(c.symbol);
    return r && inIndex(pool)(r) && tradedValueCr(r) >= f.minValueCr ? [{ ...r, price: Number(c.close), change_pct: Number(c.pct), value_cr: tradedValueCr(r) }] : [];
  });
  return pickMovers(rows, pool.caps, pool.fno, { list, segment: f.segment, cap: f.cap }, TOP_ROWS)
    .map((r) => ({ symbol: r.symbol, name: r.name, price: r.price, change_pct: r.change_pct, value_cr: r.value_cr, volume: r.volume, volume_vs_week: null }));
}
