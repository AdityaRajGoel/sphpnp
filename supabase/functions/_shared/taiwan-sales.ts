// Monthly sales of Taiwan's listed companies: every one of them has to publish its sales for a month
// by the 10th of the next. The Securities and Futures Bureau puts them out as open data, one file for
// each exchange, under the Open Government Data License, version 1.0 (https://data.gov.tw/license),
// which asks for a credit. Amounts are in thousands of Taiwan dollars, years count from 1911.
import { csvRows } from "./market-files.ts";

export const TAIWAN_SALES_FILES = [
  { suffix: ".TW", url: "https://mopsfin.twse.com.tw/opendata/t187ap05_L.csv" },
  { suffix: ".TWO", url: "https://mopsfin.twse.com.tw/opendata/t187ap05_O.csv" },
] as const;
const COLUMNS = { month: "資料年月", code: "公司代號", sales: "營業收入-當月營收", before: "營業收入-上月營收", yearAgo: "營業收入-去年當月營收", toDate: "累計營業收入-當月累計營收", toDateBefore: "累計營業收入-去年累計營收" } as const;
const REPUBLIC_YEAR = 1911, THOUSAND = 1000, MONTHS_KEPT = 24;
/** While the month's reports are still coming in, the last full list stays. */
const NEARLY_ALL = 0.9;

export type SalesMonth = { month: string; sales: number; yearAgo: number | null };
/** Newest month first. The totals run from January to the newest month, this year and last. */
export type CompanySales = { months: SalesMonth[]; toDate: number; toDateBefore: number | null };
export type SalesLine = { symbol: string; name: string; slug: string; sales: number; yearAgo: number | null; toDate: number; toDateBefore: number | null };
export type SalesList = { month: string; companies: SalesLine[] };

/** "11511" is November 2026; `back` counts months before it. */
function monthOf(text: string, back = 0): string | null {
  const found = /^(\d{3})(0[1-9]|1[0-2])$/.exec(text);
  return found ? new Date(Date.UTC(Number(found[1]) + REPUBLIC_YEAR, Number(found[2]) - 1 - back, 1)).toISOString().slice(0, 10) : null;
}
const dollars = (text: string): number | null => (/^-?\d+$/.test(text) ? Number(text) * THOUSAND : null);
const aboveNothing = (value: number | null): number | null => (value !== null && value > 0 ? value : null);

export function parseTaiwanSales(csv: string): (CompanySales & { code: string })[] {
  const [header, ...rows] = csvRows(csv);
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, header?.indexOf(name) ?? -1])) as Record<keyof typeof COLUMNS, number>;
  if (Object.values(at).includes(-1)) return [];
  return rows.flatMap((row) => {
    const amount = (key: keyof typeof COLUMNS): number | null => dollars(row[at[key]] ?? "");
    const stamp = row[at.month] ?? "", month = monthOf(stamp), previous = monthOf(stamp, 1);
    const sales = amount("sales"), before = amount("before"), toDate = amount("toDate");
    if (!month || !previous || sales === null || toDate === null) return [];
    const months: SalesMonth[] = [{ month, sales, yearAgo: aboveNothing(amount("yearAgo")) }, ...(before === null ? [] : [{ month: previous, sales: before, yearAgo: null }])];
    return [{ code: row[at.code], months, toDate, toDateBefore: aboveNothing(amount("toDateBefore")) }];
  });
}

/** A company's months with a new file's added: the file's figure for a month wins, as companies correct the last one. */
export function mergeSales(held: CompanySales | null, fresh: CompanySales): CompanySales {
  if (!held) return fresh;
  if ((fresh.months[0]?.month ?? "") < (held.months[0]?.month ?? "")) return held;
  const known = new Map(held.months.map((m) => [m.month, m]));
  const renewed = fresh.months.map((m) => ({ ...m, yearAgo: m.yearAgo ?? known.get(m.month)?.yearAgo ?? null }));
  const older = held.months.filter((m) => !renewed.some((r) => r.month === m.month));
  return { ...fresh, months: [...renewed, ...older].sort((a, b) => b.month.localeCompare(a.month)).slice(0, MONTHS_KEPT) };
}

/** Every company that has reported the newest month, largest sales first; null until nearly all have. */
export function salesList(companies: { symbol: string; name: string; slug: string; data: CompanySales }[]): SalesList | null {
  const month = companies.reduce((last, c) => (c.data.months[0]?.month > last ? c.data.months[0].month : last), "");
  const reported = companies.filter((c) => c.data.months[0]?.month === month);
  if (!month || reported.length < companies.length * NEARLY_ALL) return null;
  const lines = reported.map(({ symbol, name, slug, data }): SalesLine => ({ symbol, name, slug, sales: data.months[0].sales, yearAgo: data.months[0].yearAgo, toDate: data.toDate, toDateBefore: data.toDateBefore }));
  return { month, companies: lines.sort((a, b) => b.sales - a.sales) };
}
