/** What money put in at past month-end levels became. Pure; history only, no assumed rate anywhere. */
import { cashFlowXirr, type CashFlow } from "@/lib/calculators";
import type { Series } from "@/lib/moves-together";

export type Mode = "monthly" | "once";
export type Choices = { assets: string[]; amount: number; mode: Mode; years: number };
export type Input = { symbol: string; series: Series; asOf: string | null };
export type Span = { from: string; to: string; months: number; short: boolean; limitedBy: string[] };
export type Low = { month: string; invested: number; value: number };
export type Result = { symbol: string; invested: number; value: number; gain: number; gainPct: number; yearly: number | null; low: Low; valuedOn: string };
export type Point = { month: string; invested: number; values: number[] };
export type Run = { points: Point[]; results: Result[] };

export const PAST_VALUE_PATH = "/past-value-calculator";
export const DEFAULTS: Choices = { assets: ["^NSEI", "GC=F", "^GSPC"], amount: 5000, mode: "monthly", years: 10 };
export const MAX_ASSETS = 3;
export const MAX_YEARS = 10;
export const MIN_AMOUNT = 500;
export const maxAmount = (mode: Mode): number => (mode === "once" ? 10_000_000 : 100_000);

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const monthName = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
const monthEndDate = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

export function parseChoices(params: URLSearchParams, known: ReadonlySet<string>): Choices {
  const asked = [...new Set((params.get("a") ?? "").split(","))].filter((s) => known.has(s)).slice(0, MAX_ASSETS);
  const mode: Mode = params.get("mode") === "once" ? "once" : "monthly";
  const amount = Math.round(Number(params.get("amount")));
  const years = Number(params.get("years"));
  return {
    assets: asked.length > 0 ? asked : DEFAULTS.assets,
    mode,
    amount: amount > 0 ? clamp(amount, MIN_AMOUNT, maxAmount(mode)) : DEFAULTS.amount,
    years: Number.isInteger(years) && years > 0 ? Math.min(years, MAX_YEARS) : DEFAULTS.years,
  };
}

export const choicesParams = ({ assets, amount, mode, years }: Choices): URLSearchParams =>
  new URLSearchParams({ a: assets.join(","), amount: String(amount), mode, years: String(years) });

/** The first month of the run with no gap that reaches the newest month up to `to`. */
function runStart(series: Series, to: number): number | null {
  if (!series.get(monthName(to))) return null;
  let start = to;
  while (series.get(monthName(start - 1))) start -= 1;
  return start;
}

/** The months every asset has, ending at the newest month they all reach, at most `years` long. */
export function sharedSpan(inputs: readonly Input[], years: number): Span | null {
  const lasts = inputs.map((i) => Math.max(...[...i.series.keys()].map(monthNumber)));
  const to = Math.min(...lasts);
  if (!Number.isFinite(to)) return null;
  const starts = inputs.map((i) => runStart(i.series, to));
  if (starts.some((s) => s === null)) return null;
  const latestStart = Math.max(...(starts as number[]));
  const from = Math.max(latestStart, to - years * 12);
  if (to - from < 1) return null;
  const short = to - from < years * 12;
  const limitedBy = short ? inputs.filter((_, i) => starts[i] === latestStart).map((i) => i.symbol) : [];
  return { from: monthName(from), to: monthName(to), months: to - from, short, limitedBy };
}

/** The date of the newest level used: the latest price date when it falls in the last month, else that month's end. */
const valuedOn = (input: Input, to: string): string => (input.asOf?.startsWith(to) ? input.asOf : monthEndDate(to));

/** The month end at which the value was smallest against the money put in by then. */
function lowest(points: readonly Point[], at: number): Low {
  const rows = points.slice(1).map((p) => ({ month: p.month, invested: p.invested, value: p.values[at] }));
  return rows.reduce((low, r) => (r.value / r.invested < low.value / low.invested ? r : low));
}

function resultFor(input: Input, at: number, points: Point[], months: string[], amount: number, mode: Mode): Result {
  const last = points[points.length - 1];
  const value = last.values[at];
  const on = valuedOn(input, last.month);
  const paid = mode === "once" ? months.slice(0, 1) : months.slice(0, -1);
  const flows: CashFlow[] = [...paid.map((m) => ({ date: monthEndDate(m), amount: -amount })), { date: on, amount: value }];
  const gain = value - last.invested;
  return {
    symbol: input.symbol, invested: last.invested, value, gain, gainPct: (gain / last.invested) * 100,
    // A rate "a year" from less than a year of prices would be a stretch, so it is left out.
    yearly: months.length > 12 ? cashFlowXirr(flows) : null,
    low: lowest(points, at), valuedOn: on,
  };
}

/**
 * Monthly: one instalment at every month-end level before the newest one, which
 * only values the holding, so an unfinished month is never bought and counted again.
 * Once: the whole amount at the first level.
 */
export function simulate(inputs: readonly Input[], span: Span, amount: number, mode: Mode): Run {
  const start = monthNumber(span.from);
  const months = Array.from({ length: span.months + 1 }, (_, i) => monthName(start + i));
  const buys = (k: number) => (mode === "once" ? k === 0 : k < span.months);
  const paidBy = (k: number) => amount * (mode === "once" ? 1 : Math.min(k + 1, span.months));
  const columns = inputs.map(({ series }) => months.reduce<{ units: number; values: number[] }>((held, month, k) => {
    const level = series.get(month)!;
    const units = held.units + (buys(k) ? amount / level : 0);
    return { units, values: [...held.values, units * level] };
  }, { units: 0, values: [] }).values);
  const points = months.map((month, k) => ({ month, invested: paidBy(k), values: columns.map((c) => c[k]) }));
  return { points, results: inputs.map((input, i) => resultFor(input, i, points, months, amount, mode)) };
}

export type YearRow = Point & { latest: boolean };
export function yearEndRows(points: readonly Point[]): YearRow[] {
  return points.flatMap((p, k): YearRow[] => {
    const latest = k === points.length - 1;
    return latest || (k > 0 && p.month.endsWith("-12")) ? [{ ...p, latest }] : [];
  });
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export function durationWords(months: number): string {
  const [years, rest] = [Math.floor(months / 12), months % 12];
  if (years === 0) return count(rest, "month");
  return rest === 0 ? count(years, "year") : `${count(years, "year")} and ${count(rest, "month")}`;
}
