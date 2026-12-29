/**
 * Each month's price change, laid out by year and calendar month. Pure. Months
 * are keys ("2026-12"), so a change is only ever worked from the month before.
 */
import type { Series } from "@/lib/moves-together";

/** `cells` run January to December; a month without both its prices is null, never 0. */
export type YearRow = { year: number; cells: (number | null)[]; total: number | null };
export type CalendarMonth = { rose: number; of: number; median: number | null };
/** `calendar` is null with fewer than five full years; `unfinished` is the month still running, if it is in the grid. */
export type MonthTable = { years: YearRow[]; calendar: CalendarMonth[] | null; unfinished: string | null };

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MIN_CHANGES = 24;
const MIN_FULL_YEARS = 5;
/** A stored ₹1 lakh series is in whole rupees: below this, rounding would show in the first decimal. */
const MIN_LEVEL = 1000;
/** Prices dated this close to a month's end cover the month, allowing for a weekend and a holiday. */
const END_DAYS = 3;
const SIZE_STEPS = [3, 8];

export const monthKey = (year: number, month: number): string => `${year}-${String(month + 1).padStart(2, "0")}`;
const before = (year: number, month: number) => (month === 0 ? monthKey(year - 1, 11) : monthKey(year, month - 1));

function change(series: Series, from: string, to: string): number | null {
  const [a, b] = [series.get(from), series.get(to)];
  return a && b ? (b / a - 1) * 100 : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function yearRow(series: Series, year: number): YearRow {
  const cells = Array.from({ length: 12 }, (_, m) => change(series, before(year, m), monthKey(year, m)));
  const latest = [...series.keys()].filter((k) => k.startsWith(`${year}-`)).sort().at(-1)!;
  const isLastYear = [...series.keys()].every((k) => k.slice(0, 4) <= String(year));
  // A past year without its December has no year's change; the running year is measured to its latest price.
  const end = isLastYear ? latest : monthKey(year, 11);
  return { year, cells, total: change(series, monthKey(year - 1, 11), end) };
}

function calendarMonths(years: YearRow[], unfinished: string | null): CalendarMonth[] {
  return Array.from({ length: 12 }, (_, m) => {
    const moves = years.flatMap((y) => (y.cells[m] === null || monthKey(y.year, m) === unfinished ? [] : [y.cells[m]!]));
    return { rose: moves.filter((v) => v > 0).length, of: moves.length, median: median(moves) };
  });
}

/** Null with fewer than 24 monthly changes. */
export function monthByMonth(series: Series, unfinished: string | null): MonthTable | null {
  const all = [...new Set([...series.keys()].map((k) => Number(k.slice(0, 4))))].sort((a, b) => b - a);
  const years = all.map((year) => yearRow(series, year)).filter((y) => y.cells.some((c) => c !== null));
  if (years.reduce((n, y) => n + y.cells.filter((c) => c !== null).length, 0) < MIN_CHANGES) return null;
  const full = years.filter((y) => y.cells.every((c, m) => c !== null && monthKey(y.year, m) !== unfinished));
  return {
    years,
    calendar: full.length >= MIN_FULL_YEARS ? calendarMonths(years, unfinished) : null,
    unfinished: unfinished && series.has(unfinished) ? unfinished : null,
  };
}

/** The month of the last price, unless a later month has begun and the prices reached that month's end. */
export function unfinishedMonth(asOf: string | null | undefined, today: string): string | null {
  if (!asOf) return null;
  const month = asOf.slice(0, 7);
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return today.slice(0, 7) > month && Number(asOf.slice(8, 10)) >= lastDay - END_DAYS ? null : month;
}

export const withoutTinyLevels = (series: Series): Series => new Map([...series].filter(([, level]) => level >= MIN_LEVEL));

/** 0, 1 or 2: how big a move was, up or down. */
export const sizeStep = (value: number): number => SIZE_STEPS.filter((s) => Math.abs(value) >= s).length;
