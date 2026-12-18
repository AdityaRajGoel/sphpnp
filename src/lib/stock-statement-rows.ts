/**
 * Display-side corrections to a statement grid. The source's "YoY ... growth"
 * rows are often empty or carry a stray 0 outside the window it computed, so
 * the quarterly growth rows are recomputed from the Sales row the table shows:
 * a quarter against the same quarter four columns earlier. A row that cannot
 * be computed for any column is dropped rather than shown as a wall of dashes.
 */
import { formatStatementValue, type StatementGrid, type StatementRow } from "@/lib/statements";

const GROWTH_LABEL = /^YoY\s+Sales\s+growth\s*%?$/i;
const SALES_LABEL = /^(Sales|Revenue)$/;
const QUARTER_BACK = 4;
export const YOY_SALES_LABEL = "YoY Sales growth %";

function growthValues(sales: (number | null)[]): (number | null)[] {
  return sales.map((now, i) => {
    const then = i >= QUARTER_BACK ? sales[i - QUARTER_BACK] : null;
    if (now === null || then === null || !Number.isFinite(now) || !Number.isFinite(then) || then <= 0) return null;
    return Math.round((now / then - 1) * 1000) / 10;
  });
}

export function withComputedGrowth(grid: StatementGrid): StatementGrid {
  if (!grid.rows.some((r) => GROWTH_LABEL.test(r.label))) return grid;
  const salesRow = grid.rows.find((r) => SALES_LABEL.test(r.label));
  const computed = grid.statement === "quarter_results" && salesRow ? growthValues(salesRow.values) : null;
  const rows = grid.rows.flatMap((row): StatementRow[] => {
    if (!GROWTH_LABEL.test(row.label)) return [row];
    if (!computed || computed.every((v) => v === null)) return [];
    return [{ label: YOY_SALES_LABEL, values: computed }];
  });
  return { ...grid, rows };
}

/** Banks report "Financing Profit" (screener.in's name for revenue less interest and expenses). */
export const hasFinancingProfit = (grid: StatementGrid): boolean => grid.rows.some((r) => r.label === "Financing Profit");

/** A statement cell: percentage rows always show one decimal ("10.0%", never "10%" beside "10.4%"). */
export function formatStatementCell(label: string, value: number | null): string {
  if (value !== null && Number.isFinite(value) && label.trim().endsWith("%")) return `${value.toFixed(1)}%`;
  return formatStatementValue(label, value);
}
