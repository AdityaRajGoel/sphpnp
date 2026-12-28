import { plainNumber, signedPercent } from "@/lib/format-market";
import { metricValue, type MetricRow } from "@/lib/screener-metrics";

export type RatioArea = "Profitability" | "Growth" | "Balance sheet" | "Valuation" | "Price action";

export type KeyRatio = {
  id: string;
  area: RatioArea;
  label: string;
  /** The figure, formatted. */
  value: string;
  /** What the ratio measures, and the comparison figure where there is one. */
  definition: string;
};

type Def = {
  id: string;
  area: RatioArea;
  label: string;
  get: (row: MetricRow, sectorPe: number | null) => number | null;
  format: (v: number) => string;
  definition: (sectorPe: number | null) => string;
};

/** One decimal; a value that rounds to zero shows "0.0%", never "-0.0%". */
const pct = (v: number) => plainNumber(v, 1, "%");
const signedPct = (v: number) => signedPercent(v, 1);

/**
 * The latest figures the site holds for one company, each with its definition.
 * No thresholds, ticks or tally: a list of numbers, not a judgement of them.
 */
const RATIOS: Def[] = [
  { id: "roe", area: "Profitability", label: "Return on equity", get: (r) => metricValue(r, "roe"), format: pct, definition: () => "Net profit as a share of shareholders' equity." },
  { id: "roce", area: "Profitability", label: "Return on capital employed", get: (r) => metricValue(r, "roce"), format: pct, definition: () => "Operating profit (EBIT) as a share of equity plus debt." },
  { id: "opm", area: "Profitability", label: "Operating margin", get: (r) => metricValue(r, "opm"), format: pct, definition: () => "Operating profit as a share of revenue." },
  { id: "sales_growth", area: "Growth", label: "Sales growth, latest quarter", get: (r) => metricValue(r, "sales_growth_yoy"), format: signedPct, definition: () => "Revenue against the same quarter a year earlier." },
  { id: "profit_growth", area: "Growth", label: "Profit growth, latest quarter", get: (r) => metricValue(r, "profit_growth_yoy"), format: signedPct, definition: () => "Net profit against the same quarter a year earlier." },
  { id: "revenue_cagr", area: "Growth", label: "Revenue CAGR, 3 years", get: (r) => metricValue(r, "revenue_cagr_3y"), format: signedPct, definition: () => "Compound annual growth in revenue over three years." },
  { id: "de", area: "Balance sheet", label: "Debt to equity", get: (r) => metricValue(r, "debt_to_equity"), format: (v) => v.toFixed(2), definition: () => "Total borrowings divided by shareholders' equity." },
  { id: "accruals", area: "Balance sheet", label: "Accruals ratio", get: (r) => { const v = metricValue(r, "accruals_ratio"); return v === null ? null : v * 100; }, format: pct, definition: () => "Net profit minus operating cash flow, as a share of total assets." },
  {
    id: "pe", area: "Valuation", label: "Price to earnings",
    get: (r) => { const pe = metricValue(r, "pe"); return pe !== null && pe > 0 ? pe : null; },
    format: (v) => v.toFixed(1),
    definition: (sectorPe) => `Share price divided by earnings per share.${sectorPe ? ` Sector median: ${sectorPe.toFixed(1)}.` : ""}`,
  },
  { id: "peg", area: "Valuation", label: "PEG ratio", get: (r) => { const v = metricValue(r, "peg"); return v !== null && v > 0 ? v : null; }, format: (v) => v.toFixed(2), definition: () => "P/E divided by the earnings growth rate." },
  { id: "dma200", area: "Price action", label: "Price against 200-day average", get: (r) => metricValue(r, "distance_from_200"), format: signedPct, definition: () => "How far the last close is from the 200-day moving average." },
  { id: "beta", area: "Price action", label: "Beta, 1 year", get: (r) => metricValue(r, "beta_1y"), format: (v) => v.toFixed(2), definition: () => "How much the price moved with the Nifty 50 over a year; 1 moves in step." },
];

export function buildKeyRatios(row: MetricRow | undefined, sectorPe: number | null = null): KeyRatio[] {
  if (!row) return [];
  return RATIOS.flatMap((d) => {
    const v = d.get(row, sectorPe);
    if (v === null || !Number.isFinite(v)) return [];
    return [{ id: d.id, area: d.area, label: d.label, value: d.format(v), definition: d.definition(sectorPe) }];
  });
}
