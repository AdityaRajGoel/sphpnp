/**
 * What the US government owes, what it pays in interest and who abroad holds its bonds, as rows of
 * our monthly table. The US Treasury publishes all of it without a key, free for any use.
 * Values are in billions of dollars, except the interest rate (percent).
 */
import type { MonthlyRate } from "./world-reports.ts";

const FISCAL_DATA = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od";
export const US_HOLDERS_URL = "https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt";
/** Ten years of working days is about 2,600 rows, and of interest by kind about 5,000. */
const ONE_PAGE = "page%5Bsize%5D=10000";
const BILLION = 1e9;

export const usDebtUrl = (since: string) => `${FISCAL_DATA}/debt_to_penny?fields=record_date,tot_pub_debt_out_amt&filter=record_date:gte:${since}&sort=record_date&${ONE_PAGE}`;
export const usDebtRateUrl = (since: string) => `${FISCAL_DATA}/avg_interest_rates?fields=record_date,avg_interest_rate_amt&filter=security_desc:eq:Total%20Interest-bearing%20Debt,record_date:gte:${since}&sort=record_date&${ONE_PAGE}`;
export const usInterestUrl = (since: string) => `${FISCAL_DATA}/interest_expense?fields=record_date,month_expense_amt&filter=record_date:gte:${since}&sort=record_date&${ONE_PAGE}`;

type Dated = { period: string; value: number };

/** The dated figures of one column; the Treasury writes a missing one as the word "null". */
function column(json: unknown, name: string): Dated[] {
  const rows = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) return [];
  return (rows as Record<string, unknown>[]).flatMap((r) => {
    const value = Number(r?.[name] ?? NaN);
    return /^\d{4}-\d{2}-\d{2}$/.test(String(r?.record_date)) && r[name] !== "" && Number.isFinite(value) ? [{ period: String(r.record_date), value }] : [];
  });
}

const inBillions = (dollars: number) => Number((dollars / BILLION).toFixed(1));

/** The total debt on the last working day of each month, and on the newest day of this one. */
export function parseUsDebt(json: unknown): MonthlyRate[] {
  const lastOfMonth = new Map(column(json, "tot_pub_debt_out_amt").sort((a, b) => a.period.localeCompare(b.period)).map((d) => [d.period.slice(0, 7), d]));
  return [...lastOfMonth.values()].map((d) => ({ series: "USDEBT", period: d.period, value: inBillions(d.value) }));
}

/** The average rate on all interest-bearing debt, at each month's end. */
export function parseUsDebtRate(json: unknown): MonthlyRate[] {
  return column(json, "avg_interest_rate_amt").map((d) => ({ series: "USDEBTRATE", ...d }));
}

/** Interest for each month: the Treasury lists it by kind of bond, some of them negative. */
export function parseUsInterest(json: unknown): MonthlyRate[] {
  const months = column(json, "month_expense_amt").reduce((sums, d) => new Map(sums).set(d.period, (sums.get(d.period) ?? 0) + d.value), new Map<string, number>());
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([period, value]) => ({ series: "USINTEREST", period, value: inBillions(value) }));
}

/** The Treasury's table of major foreign holders: one row a country, one column a month. */
export function parseUsHolders(text: string): MonthlyRate[] {
  const lines = text.split(/\r?\n/).map((l) => l.split("\t").map((c) => c.trim()));
  const start = lines.findIndex((c) => c[0] === "Country" && /^\d{4}-\d{2}$/.test(c[1] ?? ""));
  if (start < 0) return [];
  const months = lines[start].slice(1);
  const end = lines.findIndex((c, i) => i > start && c[0] === "Grand Total");
  return lines.slice(start + 1, end + 1).filter(([name]) => name && name !== "All Other").flatMap(([name, ...cells]) =>
    cells.flatMap((cell, i) => (/^\d{4}-\d{2}$/.test(months[i] ?? "") && /^[\d,.]+$/.test(cell) ? [{ series: `USHOLDER:${name}`, period: `${months[i]}-01`, value: Number(cell.replaceAll(",", "")) }] : [])));
}
