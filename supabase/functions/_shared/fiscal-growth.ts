/**
 * Three-year compound growth from the stored annual results.
 *
 * It used to be worked out from the quarterly rows the balance sheets happened to cover,
 * usually two single quarters eighteen months apart, so Reliance read +16.5% where its fiscal
 * years give +6.4% (Dec 2026). A growth rate named "3 years" compares fiscal years three apart.
 */
export type AnnualGrid = { periods: string[]; rows: { label: string; values: (number | null)[] }[] };

const FISCAL_PERIOD = /^([A-Z][a-z]{2}) (\d{4})(?: \(S\))?$/;

/** Percent a year, or null without both years or when either is not positive. "TTM" is not a fiscal year. */
export function fiscalYearCagr(grid: AnnualGrid | null | undefined, label: RegExp, years = 3): number | null {
  const values = grid?.rows.find((row) => label.test(row.label))?.values;
  if (!grid || !values) return null;
  const dated = grid.periods.flatMap((period, i) => {
    const m = FISCAL_PERIOD.exec(period);
    return m ? [{ month: m[1], year: Number(m[2]), value: values[i] ?? null }] : [];
  });
  const newest = dated[dated.length - 1];
  const start = newest && dated.find((p) => p.month === newest.month && p.year === newest.year - years);
  if (!start || newest.value === null || start.value === null || newest.value <= 0 || start.value <= 0) return null;
  return ((newest.value / start.value) ** (1 / years) - 1) * 100;
}

export const REVENUE_ROW = /^(Sales|Revenue)$/;
export const PROFIT_ROW = /^Net Profit$/;
