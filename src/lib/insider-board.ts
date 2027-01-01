import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** One open-market insider trade, as the board needs it. */
export type BoardTrade = { symbol: string; category: string | null; transaction: string; mode: string | null; value: number | null; traded_to?: string | null };

export type InsiderNet = { symbol: string; bought: number; sold: number; net: number; promoterNet: number; trades: number };

const isPromoter = (c: string | null) => /promoter/i.test(c ?? "");

/**
 * Net insider money per company, open-market trades only: ESOP exercises, gifts
 * and inter-se transfers move shares without anyone judging the price.
 * Returns the biggest net buyers and net sellers, largest first.
 */
export function insiderBoard(trades: BoardTrade[], top = 8): { buying: InsiderNet[]; selling: InsiderNet[] } {
  const bySymbol = new Map<string, InsiderNet>();
  for (const t of trades) {
    if (!t.value || t.value <= 0 || !/^market/i.test(t.mode ?? "")) continue;
    const side = t.transaction === "buy" ? 1 : t.transaction === "sell" ? -1 : 0;
    if (!side) continue;
    const row = bySymbol.get(t.symbol) ?? { symbol: t.symbol, bought: 0, sold: 0, net: 0, promoterNet: 0, trades: 0 };
    if (side > 0) row.bought += t.value; else row.sold += t.value;
    row.net += side * t.value;
    if (isPromoter(t.category)) row.promoterNet += side * t.value;
    row.trades++;
    bySymbol.set(t.symbol, row);
  }
  const all = [...bySymbol.values()];
  return {
    buying: all.filter((r) => r.net > 0).sort((a, b) => b.net - a.net).slice(0, top),
    selling: all.filter((r) => r.net < 0).sort((a, b) => a.net - b.net).slice(0, top),
  };
}

/** Open-market insider trades of the last `days` days, across every tracked stock. */
export async function recentInsiderTrades(days = 30): Promise<BoardTrade[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  // Paged: a busy month passes the 1,000 rows one answer carries (1,083 in December 2026).
  return allPages<BoardTrade>((from, to) => (supabase
    .from("nse_insider_trades" as never) as ReturnType<typeof supabase.from>)
    .select("symbol, category, transaction, mode, value, traded_to")
    .gte("traded_to", since)
    .in("transaction", ["buy", "sell"])
    .ilike("mode", "market%")
    // Shares only, each trade once, and no value that does not fit the price (migration 20270103140000).
    .ilike("security", "equity%")
    .eq("repeated", false)
    .not("value_fits", "is", false)
    .order("disclosure_id")
    .range(from, to) as unknown as PromiseLike<{ data: BoardTrade[] | null; error: { message: string } | null }>);
}
