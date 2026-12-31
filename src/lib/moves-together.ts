/**
 * How closely two things have moved, from monthly levels. Pure. Months are keys
 * ("2026-12"), so two series are always paired by month and never by position.
 */
import { soundFrom } from "../../supabase/functions/_shared/sound-months";

export type Series = ReadonlyMap<string, number>;
export type Move = { month: string; a: number; b: number };
export type PairLink = { correlation: number; months: number; from: string; to: string };
export type Years = 3 | 5 | 10;

export const MIN_MONTHS = 24;
const LAKH = 100_000;

const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const monthName = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;

/** A stored ₹1 lakh series: consecutive months from `from`, without any before a fault in the data. */
export function seriesFrom(growth: { from: string; inr: number[] } | null | undefined): Series {
  if (!growth) return new Map();
  const start = monthNumber(growth.from);
  const sound = soundFrom(growth.inr);
  return new Map(growth.inr.slice(sound).map((level, i) => [monthName(start + sound + i), level]));
}

/** The last level of each month, from daily rows in date order. */
export function monthEndSeries(days: { date: string; close: number }[]): Series {
  return new Map(days.filter((d) => d.close > 0).map((d) => [d.date.slice(0, 7), d.close]));
}

/** Both sides' monthly moves, for months where each has this month and the one before, over the last `years`. */
export function pairMoves(a: Series, b: Series, years: Years): Move[] {
  const moves = [...a.keys()].sort().flatMap((month): Move[] => {
    const before = monthName(monthNumber(month) - 1);
    const [a0, a1, b0, b1] = [a.get(before), a.get(month), b.get(before), b.get(month)];
    return a0 && a1 && b0 && b1 ? [{ month, a: a1 / a0 - 1, b: b1 / b0 - 1 }] : [];
  });
  if (moves.length === 0) return [];
  const first = monthNumber(moves[moves.length - 1].month) - years * 12;
  return moves.filter((m) => monthNumber(m.month) > first);
}

const mean = (xs: number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

/** Correlation of the moves, or null with fewer than 24 of them or a side that never moved. */
export function correlationOf(moves: Move[]): PairLink | null {
  if (moves.length < MIN_MONTHS) return null;
  const [ma, mb] = [mean(moves.map((m) => m.a)), mean(moves.map((m) => m.b))];
  const covariance = mean(moves.map((m) => (m.a - ma) * (m.b - mb)));
  const spread = Math.sqrt(mean(moves.map((m) => (m.a - ma) ** 2)) * mean(moves.map((m) => (m.b - mb) ** 2)));
  if (!(spread > 0)) return null;
  return { correlation: covariance / spread, months: moves.length, from: moves[0].month, to: moves[moves.length - 1].month };
}

export const pairLink = (a: Series, b: Series, years: Years): PairLink | null => correlationOf(pairMoves(a, b, years));

export function moveCounts(moves: Move[]): { rose: number; fell: number; apart: number; flat: number } {
  const count = (test: (m: Move) => boolean) => moves.filter(test).length;
  return {
    rose: count((m) => m.a > 0 && m.b > 0),
    fell: count((m) => m.a < 0 && m.b < 0),
    apart: count((m) => m.a * m.b < 0),
    flat: count((m) => m.a === 0 || m.b === 0),
  };
}

export function extremes(moves: Move[], side: "a" | "b"): { best: Move; worst: Move } | null {
  if (moves.length === 0) return null;
  return {
    best: moves.reduce((top, m) => (m[side] > top[side] ? m : top)),
    worst: moves.reduce((low, m) => (m[side] < low[side] ? m : low)),
  };
}

/** Two decimals with a true minus sign. */
export function figure(correlation: number): string {
  const text = Math.abs(correlation).toFixed(2);
  return correlation < 0 && text !== "0.00" ? `−${text}` : text;
}

export function linkWords(correlation: number): string {
  const shown = Number(correlation.toFixed(2));
  if (shown >= 0.6) return "usually moved the same way";
  if (shown >= 0.3) return "often moved the same way";
  if (shown > -0.3) return "no steady link";
  return shown > -0.6 ? "often moved opposite ways" : "usually moved opposite ways";
}

/** 0 (no link) to 4 (very close), by strength whatever the direction. */
export const shadeStep = (correlation: number): number => Math.min(4, Math.floor(Math.abs(Number(correlation.toFixed(2))) * 5));

/** The run of months with no gap up to the latest, as a ₹1 lakh series for the chart. */
export function toGrowth(series: Series): { from: string; inr: number[] } | null {
  const months = [...series.keys()].sort();
  const start = months.reduce((from, m, i) => (i > 0 && monthNumber(m) - monthNumber(months[i - 1]) !== 1 ? i : from), 0);
  const run = months.slice(start);
  if (run.length < 2) return null;
  const base = series.get(run[0])!;
  return { from: run[0], inr: run.map((m) => Math.round((series.get(m)! / base) * LAKH)) };
}

/** Every other series with enough shared months, most closely moved first. */
export function rankAgainst(symbol: string, own: Series, others: ReadonlyMap<string, Series>, years: Years): (PairLink & { symbol: string })[] {
  return [...others]
    .flatMap(([other, series]) => {
      const link = other === symbol ? null : pairLink(own, series, years);
      return link ? [{ symbol: other, ...link }] : [];
    })
    .sort((x, y) => y.correlation - x.correlation);
}

export const MOVES_PATH = "/global-markets/moves-together";
export const YEAR_CHOICES: Years[] = [3, 5, 10];
export const yearsFrom = (text: string | null): Years => YEAR_CHOICES.find((y) => String(y) === text) ?? 5;
export const pairHref = (a: string, b: string, years: Years): string => `${MOVES_PATH}?${new URLSearchParams({ a, b, ...(years === 5 ? {} : { y: String(years) }) })}`;
export const monthLabel = (month: string): string => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** The month-end levels the period's moves were worked out from: the first move's starting month onwards. */
export const fromMonth = (series: Series, firstMove: string): Series => {
  const start = monthName(monthNumber(firstMove) - 1);
  return new Map([...series].filter(([month]) => month >= start));
};
