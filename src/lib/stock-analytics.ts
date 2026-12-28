import { supabase } from "@/integrations/supabase/client";
import { plainNumber, signedPercent } from "@/lib/format-market";

/**
 * The computed per-stock measures: risk and technicals from
 * stock_price_analytics and statement ratios from stock_fundamental_scores.
 * (The model forecast band in stock_forecasts is no longer shown: a forward
 * price range for a named stock reads as a projection by us.)
 *
 * Both are read from their `_latest` views, which pick the newest row per
 * symbol. Every field is nullable because the computation that produced it
 * refuses rather than guesses - a stock with four months of bars has no
 * 52-week position, and the page must render that as absent, not as zero.
 */

export type PriceAnalytics = {
  as_of: string;
  observations: number;
  actions_applied: number;
  benchmark: string | null;
  volatility_1y: number | null;
  downside_volatility_1y: number | null;
  var_95: number | null;
  cvar_95: number | null;
  max_drawdown_1y: number | null;
  drawdown_from_peak: number | null;
  beta_1y: number | null;
  correlation_1y: number | null;
  atr_pct_14: number | null;
  rsi_14: number | null;
  return_1m: number | null;
  return_3m: number | null;
  return_6m: number | null;
  return_1y: number | null;
  week52_high: number | null;
  week52_low: number | null;
  week52_position: number | null;
  volume_zscore: number | null;
  delivery_recent: number | null;
  delivery_change: number | null;
  sma_20: number | null;
  sma_50: number | null;
  sma_200: number | null;
  distance_from_200: number | null;
  ma_trend: "golden" | "death" | null;
  macd: number | null;
  macd_signal: number | null;
  macd_histogram: number | null;
  bollinger_upper: number | null;
  bollinger_lower: number | null;
  bollinger_percent_b: number | null;
  bollinger_bandwidth: number | null;
  stochastic_k: number | null;
  stochastic_d: number | null;
  adx: number | null;
  plus_di: number | null;
  minus_di: number | null;
  obv_trend_20: number | null;
  money_flow_index: number | null;
  vwap: number | null;
  close_vs_vwap: number | null;
  relative_strength_3m: number | null;
};

export type PiotroskiCriterion = { name: string; passed: boolean | null; unavailable?: string };

export type FundamentalScores = {
  period_end: string;
  basis: string;
  piotroski_score: number | null;
  piotroski_testable: number | null;
  piotroski_criteria: PiotroskiCriterion[] | null;
  /**
   * The score's own periods, which are usually NOT `period_end` above: the
   * ratios need one period, the score needs two a year apart, and the two
   * sources rarely carry the same quarters.
   */
  piotroski_period_end: string | null;
  piotroski_compared_with: string | null;
  net_debt: number | null;
  net_debt_to_equity: number | null;
  accruals_ratio: number | null;
  cash_conversion: number | null;
  capex_intensity: number | null;
  free_cash_flow: number | null;
  fcf_yield: number | null;
  ev_to_sales: number | null;
  peg: number | null;
  payout_ratio: number | null;
  revenue_cagr_3y: number | null;
  profit_cagr_3y: number | null;
};

export type StockAnalytics = {
  price: PriceAnalytics | null;
  fundamentals: FundamentalScores | null;
};

const EMPTY: StockAnalytics = { price: null, fundamentals: null };

/**
 * Both in parallel. A failure on any one yields null for that section
 * rather than failing the page: these are supplementary panels, and a stock
 * page that renders without its risk block is far better than one that does not
 * render at all.
 */
export async function loadStockAnalytics(symbol: string): Promise<StockAnalytics> {
  // The generated database types predate these views, so the view names are
  // cast the same way the screener loaders cast theirs.
  const view = (name: string) => supabase.from(name as never) as unknown as ReturnType<typeof supabase.from>;
  const [price, fundamentals] = await Promise.all([
    view("stock_price_analytics_latest").select("*").eq("symbol", symbol).maybeSingle(),
    view("stock_fundamental_scores_latest").select("*").eq("symbol", symbol).maybeSingle(),
  ]);

  return {
    price: (price.data as unknown as PriceAnalytics | null) ?? null,
    fundamentals: (fundamentals.data as unknown as FundamentalScores | null) ?? null,
  };
}

export const emptyStockAnalytics = EMPTY;

/** Percentage with an explicit sign, or a dash when the measure was withheld. */
export const formatSignedPct = (value: number | null, digits = 1): string =>
  value === null || !Number.isFinite(value) ? "—" : signedPercent(value, digits);

export const formatPct = (value: number | null, digits = 1): string =>
  value === null || !Number.isFinite(value) ? "—" : plainNumber(value, digits, "%");

export const formatNumber = (value: number | null, digits = 2): string =>
  value === null || !Number.isFinite(value) ? "—" : plainNumber(value, digits);

/** Where an RSI reading sits against the conventional 30 and 70 lines; a range, not a signal. */
export const rsiZone = (rsi: number | null): "30 or below" | "neutral" | "70 or above" | null =>
  rsi === null ? null : rsi >= 70 ? "70 or above" : rsi <= 30 ? "30 or below" : "neutral";
