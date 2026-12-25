import { supabase } from "@/integrations/supabase/client";
import type { EodBar } from "@/lib/lite-stock";

/** How the price stood just before and just after a quarter's results reached the exchange. */
export type ResultReaction = {
  period_end: string;
  /** The day (India) the results were filed. */
  filed_on: string;
  before: { date: string; close: number };
  after: { date: string; close: number };
  changePct: number;
};
export type ResultDate = { symbol: string; period_end: string; filed_at: string };

const IST_MS = 5.5 * 3_600_000;
/** Longer than any run of holidays: a gap this wide means the bars around the filing are missing. */
const MAX_GAP_DAYS = 10;
const DAY_MS = 86_400_000;
/** A quarter filed this long after it ended is an old filing entered late, not its results day. */
const MAX_FILING_DELAY_DAYS = 120;
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

export async function loadResultDates(symbol: string): Promise<ResultDate[]> {
  const { data, error } = await (supabase.from("stock_result_dates" as never) as ReturnType<typeof supabase.from>)
    .select("symbol,period_end,filed_at").eq("symbol", symbol).order("period_end", { ascending: false }).limit(12);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ResultDate[];
}

/**
 * From the last close before the filing day to the close of the session after it. The filing can
 * reach the exchange before, during or after trading, or the evening after the board met, so the
 * window covers both days rather than guess which one answered the results. Newest first; a
 * quarter whose next session has not closed yet is left out.
 */
export function resultReactions(dates: readonly ResultDate[], bars: readonly EodBar[]): ResultReaction[] {
  return dates.flatMap(({ period_end, filed_at }) => {
    const filed_on = new Date(Date.parse(filed_at) + IST_MS).toISOString().slice(0, 10);
    if (days(period_end, filed_on) > MAX_FILING_DELAY_DAYS) return [];
    const before = bars.filter((b) => b.trade_date < filed_on).at(-1);
    const after = bars.find((b) => b.trade_date > filed_on);
    if (!before || !after || days(before.trade_date, after.trade_date) > MAX_GAP_DAYS) return [];
    return [{
      period_end, filed_on,
      before: { date: before.trade_date, close: before.close },
      after: { date: after.trade_date, close: after.close },
      changePct: (after.close / before.close - 1) * 100,
    }];
  });
}
