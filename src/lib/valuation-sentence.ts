import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { valuationStats } from "@/lib/market-data";

export type PeHistoryRow = { trade_date: string; pe: number | null };

/** The index's whole P/E history, oldest first (it outgrew a single 1,000-row read). */
export function loadPeHistory(indexName: string): Promise<PeHistoryRow[]> {
  return allPages<PeHistoryRow>((from, to) =>
    (supabase.from("index_valuation_daily" as never) as ReturnType<typeof supabase.from>)
      .select("trade_date,pe").eq("index_name", indexName).not("pe", "is", null).order("trade_date").range(from, to) as never);
}

/**
 * "Nifty 50 P/E is 22.1, higher than on 68% of days since 2015." The same sentence whatever the number,
 * so a high or a low reading carries no verdict. Null with under 20 days of history.
 */
export function valuationSentence(label: string, rows: PeHistoryRow[]): string | null {
  const stats = valuationStats(rows.map((r) => r.pe));
  if (!stats) return null;
  const since = rows[0].trade_date.slice(0, 4);
  return `${label} P/E is ${stats.current.toFixed(1)}, higher than on ${Math.round(stats.percentile)}% of days since ${since}.`;
}
