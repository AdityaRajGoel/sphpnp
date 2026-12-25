import { supabase } from "@/integrations/supabase/client";
import type { CorporateAction } from "@/hooks/useStockFundamentals";
import type { EodBar } from "@/lib/lite-stock";
import type { PriceAnalytics } from "@/lib/stock-analytics";
import { adjustForCorporateActions, computePriceAnalytics, type Bar } from "../../supabase/functions/_shared/price-analytics";
import { technicalColumns } from "../../supabase/functions/_shared/technical-indicators";

const BENCHMARK = "Nifty 50";
const BENCHMARK_BARS = 400;
/** Below this many sessions most measures are withheld, and a panel of dashes helps nobody. */
const MIN_SESSIONS = 60;

/** The measures sync-price-analytics stores for the screener's stocks, worked out here for any other. */
export function riskFromBars(bars: readonly EodBar[], benchmark: Bar[], actions: CorporateAction[]): PriceAnalytics | null {
  if (bars.length < MIN_SESSIONS) return null;
  const analytics = computePriceAnalytics([...bars] as Bar[], benchmark, actions);
  if (!analytics) return null;
  const adjusted = adjustForCorporateActions([...bars] as Bar[], actions).bars;
  return { ...analytics, ...technicalColumns(adjusted, benchmark), benchmark: BENCHMARK };
}

export async function loadRisk(bars: readonly EodBar[], actions: CorporateAction[]): Promise<PriceAnalytics | null> {
  const { data, error } = await (supabase.from("index_valuation_daily" as never) as ReturnType<typeof supabase.from>).select("trade_date,close")
    .eq("index_name", BENCHMARK).order("trade_date", { ascending: false }).limit(BENCHMARK_BARS);
  if (error) throw new Error(error.message);
  return riskFromBars(bars, ((data ?? []) as unknown as Bar[]).slice().reverse(), actions);
}
