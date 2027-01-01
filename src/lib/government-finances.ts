/** What the monthly accounts of the Union government say about a year so far, and about whole years. */
import type { AccountsMonth, TaxMonth } from "../../supabase/functions/_shared/government-accounts";

const YEAR = 12;
const APRIL = 4;
type Dated = { period: string };
/** Names of the amounts a month holds. */
type AmountOf<T> = { [K in keyof T]-?: T[K] extends number | null ? K : never }[keyof T];

/** The year a month's financial year began in: March 2026 is in the one that began in 2025. */
export const yearBegan = (period: string): number => Number(period.slice(0, 4)) - (Number(period.slice(5, 7)) < APRIL ? 1 : 0);
export const yearName = (began: number): string => `${began}-${String((began + 1) % 100).padStart(2, "0")}`;
const total = <T extends Dated>(rows: T[], key: AmountOf<T>): number => rows.reduce((sum, r) => sum + Number(r[key] ?? 0), 0);

/** The months of the newest year, and the same months of the year before. */
export function soFar<T extends Dated>(months: T[]): { now: T[]; before: T[] } {
  const began = yearBegan(months[months.length - 1].period);
  const now = months.filter((m) => yearBegan(m.period) === began);
  return { now, before: months.filter((m) => yearBegan(m.period) === began - 1).slice(0, now.length) };
}

/** Each month with the eleven before it: what one month alone hides, as taxes fall due in a few of them. */
export function rolling<T extends Dated>(months: T[], keys: AmountOf<T>[]): ({ x: string } & Record<string, number | string>)[] {
  return months.slice(YEAR - 1).map((m, i) => ({ x: m.period, ...Object.fromEntries(keys.map((key) => [key as string, total(months.slice(i, i + YEAR), key)])) }));
}

export type YearLine = { year: string; received: number; spent: number; capital: number; interest: number; deficit: number };
/** Whole years only, newest first. */
export function wholeYears(months: AccountsMonth[]): YearLine[] {
  const began = [...new Set(months.map((m) => yearBegan(m.period)))].reverse();
  return began.flatMap((year) => {
    const own = months.filter((m) => yearBegan(m.period) === year);
    return own.length < YEAR ? [] : [{ year: yearName(year), received: total(own, "received"), spent: total(own, "spent"), capital: total(own, "capital"), interest: total(own, "interest"), deficit: total(own, "deficit") }];
  });
}

export type TaxKey = Exclude<keyof TaxMonth, "period" | "gross" | "states">;
export type TaxLine = { key: TaxKey | "other"; now: number; before: number; share: number; change: number | null };
const TAXES: TaxKey[] = ["income", "corporate", "gst", "excise", "customs", "trading"];
/** Every tax this year beside the same months last year, largest first; the small ones left over are "other". */
export function taxLines(taxes: TaxMonth[]): TaxLine[] {
  const { now, before } = soFar(taxes);
  const [gross, grossBefore] = [total(now, "gross"), total(before, "gross")];
  const line = (key: TaxLine["key"], a: number, b: number): TaxLine => ({ key, now: a, before: b, share: (a / gross) * 100, change: b > 0 ? (a / b - 1) * 100 : null });
  const named = TAXES.map((key) => line(key, total(now, key), total(before, key)));
  const rest = (of: "now" | "before", all: number) => all - named.reduce((sum, t) => sum + t[of], 0);
  return [...named.sort((a, b) => b.now - a.now), line("other", rest("now", gross), rest("before", grossBefore))];
}
export const sumOf = total;
