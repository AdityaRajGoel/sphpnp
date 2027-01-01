/**
 * The Union government's accounts by month, from the Controller General of Accounts (cga.nic.in), which
 * publishes them as web pages made in Word: one "at a glance" page beside the Budget, and two pages of
 * month-by-month tables that hold this financial year and the one before. Amounts are in rupees crore.
 * A missing table throws, as does a month whose spending, receipts and deficit do not agree.
 */

/** Received, spent and borrowed in one month. Months can be below zero: refunds and the states' share are taken off. */
export interface AccountsMonth { period: string; tax: number; nonTax: number; received: number; revenueSpent: number; interest: number; capital: number; spent: number; deficit: number }
/** Tax before the states' share is taken off. `trading` is the securities transaction tax, told apart since April 2023. */
export interface TaxMonth { period: string; gross: number; corporate: number; income: number; trading: number | null; gst: number; customs: number; excise: number; states: number }
export type BudgetKey = "received" | "tax" | "nonTax" | "spent" | "interest" | "capital" | "deficit";
export interface AccountsReport {
  /** The newest month in the accounts. */
  period: string;
  /** The year's figure is the Budget's, or from February the revised one. */
  revised: boolean;
  budget: { key: BudgetKey; year: number; soFar: number; /** Percent of its own budget reached by the same month a year earlier. */ before: number | null }[];
  months: AccountsMonth[];
  taxes: TaxMonth[];
}

const MONTHS = ["april", "may", "june", "july", "august", "september", "october", "november", "december", "january", "february", "march"];
const PAD = 2;
/** Tables are rounded to a crore month by month. */
const ROUNDING = 20;
const plain = (markup: string): string => markup.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;|\u00a0/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
const amount = (cell: string | undefined): number | null => {
  const digits = (cell ?? "").replace(/[,\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(digits) ? Number(digits) : null;
};
const rowsOf = (markup: string): string[][] => [...markup.matchAll(/<tr[\s>][\s\S]*?<\/tr>/gi)].map((row) => [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => plain(cell[1])));
/** The first day of a month of the financial year that began in April of `year`. */
const dateOf = (year: number, month: number): string => `${month < 9 ? year : year + 1}-${String(((month + 3) % 12) + 1).padStart(PAD, "0")}-01`;

type Series = Map<string, number>;
/**
 * A month's figure beside its running total, from April on. The pages are typed by hand, and now and then the two
 * disagree: when a later total fits the months again the total was the slip, otherwise the month was.
 */
export function settle(rows: { value: number; running: number }[]): number[] {
  const sums = (values: number[]) => values.map((_, i) => values.slice(0, i + 1).reduce((a, b) => a + b, 0));
  return rows.reduce<number[]>((done, row, i) => {
    const before = done.reduce((a, b) => a + b, 0);
    const fits = (from: number) => sums(rows.slice(from).map((r) => r.value)).some((sum, n) => Math.abs(before + sum - rows[from + n].running) <= ROUNDING);
    return [...done, fits(i) ? row.value : row.running - before];
  }, []);
}
/** Every month-by-month table of a page by its title, letters only ("TAXREVENUENETCUSTOMS"). */
export function monthTables(markup: string, year: number): Map<string, Series> {
  return new Map(markup.split(/Monthly\s+Trend/i).slice(1).flatMap((part): [string, Series][] => {
    const title = plain(part.split(/refer/i)[0].replace(/<[^>]*$/, "")).toUpperCase().replace(/[^A-Z]/g, "");
    const rows = rowsOf(part).flatMap((cells) => { const month = MONTHS.findIndex((m) => cells[0]?.toLowerCase().replace(/\s/g, "").startsWith(m)); return month < 0 ? [] : [{ month, cells }]; });
    // Columns: this year's month and running total, then last year's. A year is read as far as it is whole.
    const values = [{ column: 3, of: year - 1 }, { column: 1, of: year }].flatMap(({ column, of }) => {
      const read = rows.map(({ cells }) => ({ value: amount(cells[column]), running: amount(cells[column + 1]) }));
      const end = read.findIndex((r) => r.value === null || r.running === null);
      const whole = read.slice(0, end < 0 ? read.length : end) as { value: number; running: number }[];
      return settle(whole).map((value, i): [string, number] => [dateOf(of, rows[i].month), value]);
    });
    return values.length > 0 ? [[title, new Map(values)]] : [];
  }));
}

const need = (tables: Map<string, Series>, ...titles: string[]): Series => {
  const found = titles.map((t) => tables.get(t)).find((t) => t !== undefined);
  if (!found) throw new Error(`accounts: no table ${titles[0]}`);
  return found;
};
const TAX = "TAXREVENUENET";
const monthsOf = (series: Series): string[] => [...series.keys()].sort();

/** Pages before 2017-18 split spending into plan and non-plan and cannot be read here; that first page restates 2016-17. */
export function accountsMonths(markup: string, year: number): AccountsMonth[] {
  const t = monthTables(markup, year);
  const [tax, nonTax, received, spent, deficit, shortfall] = [need(t, TAX), need(t, "NONTAXREVENUE"), need(t, "TOTALRECEIPTS"), need(t, "TOTALEXPENDITURE"), need(t, "FISCALDEFICIT"), need(t, "REVENUEDEFICIT")];
  const [interest, capital] = [need(t, "REVENUEEXPENDITUREINTERESTPAYMENTS"), need(t, "CAPITALEXPENDITURE")];
  // One page left a March out of a table: the month then stays as an earlier page gave it.
  return monthsOf(deficit).filter((period) => [tax, nonTax, received, spent, shortfall, interest, capital].every((s) => s.has(period))).map((period) => {
    const of = (series: Series): number => series.get(period)!;
    const row = { period, tax: of(tax), nonTax: of(nonTax), received: of(received), revenueSpent: of(shortfall) + of(tax) + of(nonTax), interest: of(interest), capital: of(capital), spent: of(spent), deficit: of(deficit) };
    if (Math.abs(row.spent - row.received - row.deficit) > ROUNDING) throw new Error(`accounts: ${period} spending less receipts is not the deficit`);
    return row;
  });
}

export function taxMonths(markup: string, year: number): TaxMonth[] {
  const t = monthTables(markup, year);
  const named = (...names: string[]) => need(t, ...names.map((n) => TAX + n));
  const [gross, corporate, income, customs, excise, states] = [named("GROSSTAXREVENUE"), named("CORPORATETAX", "CORPORATIONTAX"), named("TAXESONINCOMEOTHERTHANCORPORATETAX", "INCOMETAX"), named("CUSTOMS"), named("UNIONEXCISEDUTIES"), named("ASSIGNMENTTOSTATES")];
  const trading = t.get(`${TAX}SECURITIESTRANSACTIONTAX`);
  const gst = ["CENTRALGOODSANDSERVICESTAX", "UTGOODSANDSERVICETAX", "INTEGRATEDGOODSANDSERVICETAX", "GOODSANDSERVICETAXCOMPENSATIONCESS"].flatMap((name) => t.get(TAX + name) ?? []);
  return monthsOf(gross).map((period) => {
    const of = (series: Series): number => series.get(period) ?? 0;
    return { period, gross: of(gross), corporate: of(corporate), income: of(income), trading: trading?.get(period) ?? null, gst: gst.reduce((sum, s) => sum + of(s), 0), customs: of(customs), excise: of(excise), states: of(states) };
  });
}

const BUDGET_LINES: [BudgetKey, RegExp][] = [
  ["tax", /^tax revenue/i], ["nonTax", /^non-?\s*tax revenue/i], ["received", /^total receipts/i], ["interest", /interest payments/i], ["capital", /^capital expenditure/i], ["spent", /^total expenditure/i], ["deficit", /^fiscal deficit/i],
];
/** The "at a glance" page: the year's figure, the amount so far, and how far the year before had got. */
export function budgetLines(markup: string): Pick<AccountsReport, "budget" | "revised"> {
  const rows = rowsOf(markup);
  const budget = BUDGET_LINES.map(([key, label]) => {
    const row = rows.find((cells) => cells.some((c) => label.test(c)) && cells.filter((c) => amount(c) !== null).length >= 2);
    const at = row?.findIndex((c) => label.test(c)) ?? -1;
    const [year, soFar] = (row ?? []).slice(at + 1).flatMap((c) => amount(c) ?? []);
    if (!year || soFar === undefined) throw new Error(`accounts at a glance: no ${key}`);
    const before = /\(\s*(-?[\d.]+)\s*%?\s*\)/.exec((row ?? []).slice(at + 1).join(" "))?.[1];
    return { key, year, soFar, before: before ? Number(before) : null };
  });
  return { budget, revised: /revised\s+estimates/i.test(plain(markup).slice(0, 4000)) };
}

/** Later pages come last and replace what earlier ones said: each page restates the year before it. */
export function mergeMonths<T extends { period: string }>(...lists: T[][]): T[] {
  return [...new Map(lists.flat().map((m) => [m.period, m])).values()].sort((a, b) => a.period.localeCompare(b.period));
}

export function accountsReport(glance: string, months: AccountsMonth[], taxes: TaxMonth[]): AccountsReport {
  const period = months[months.length - 1]?.period;
  if (!period || taxes[taxes.length - 1]?.period !== period) throw new Error("accounts: the two pages end in different months");
  const gap = months.findIndex((m, i) => i > 0 && dateOf(Number(months[0].period.slice(0, 4)) + Math.floor(i / 12), i % 12) !== m.period);
  if (gap > 0) throw new Error(`accounts: a month is missing before ${months[gap].period}`);
  const { budget, revised } = budgetLines(glance);
  const year = Number(period.slice(0, 4)) - (Number(period.slice(5, 7)) < 4 ? 1 : 0);
  const soFar = months.filter((m) => m.period >= `${year}-04-01`).reduce((sum, m) => sum + m.deficit, 0);
  const stated = budget.find((b) => b.key === "deficit")!.soFar;
  if (Math.abs(stated - soFar) > ROUNDING) throw new Error(`accounts: the deficit so far is ${stated} on one page and ${soFar} on the other`);
  return { period, revised, budget, months, taxes };
}
