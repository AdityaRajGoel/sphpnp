/** The multi-year growth tables stored with a stock's statements, as one row per measure. */
type GrowthTable = { title: string; values: { period: string; pct: number | null }[] };
export type GrowthRow = { label: string; years10: number | null; years5: number | null; years3: number | null; latest: number | null };

const MEASURES: [RegExp, string][] = [
  [/sales growth/i, "Sales"], [/profit growth/i, "Profit"], [/stock price/i, "Share price"], [/return on equity/i, "Return on equity"],
];
/** The last column is named by measure: trailing twelve months, one year, or the last financial year. */
const LATEST = /^(ttm|1 year|last year)$/i;

export function growthRows(tables: GrowthTable[] | null | undefined): GrowthRow[] {
  return MEASURES.flatMap(([title, label]) => {
    const values = tables?.find((t) => title.test(t.title))?.values ?? [];
    const of = (period: RegExp) => values.find((v) => period.test(v.period))?.pct ?? null;
    const row = { label, years10: of(/^10 years$/i), years5: of(/^5 years$/i), years3: of(/^3 years$/i), latest: of(LATEST) };
    return [row.years10, row.years5, row.years3, row.latest].some((n) => n !== null) ? [row] : [];
  });
}
