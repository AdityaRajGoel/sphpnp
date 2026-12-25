// Prices across a bonus, split or consolidation, which changes the share price without
// changing what a holder owns. NSE's end-of-day files still print the old previous close on
// the day it takes effect, so Shivalik Bimetal's 2:1 bonus read as a 67% fall on 24 Dec 2026.
//
// Every adjustment is checked against the price itself: one the opening price does not bear
// out is not made. Pure: no fetch, no Deno APIs.

import { parseAdjustmentRatio, type CorporateAction } from "./price-analytics.ts";

/** How far a day may open from the adjusted previous close. NSE's widest price band is 20%. */
const MAX_OPENING_GAP = 0.25;
const near = (open: number, close: number) => close > 0 && Math.abs(open / close - 1) <= MAX_OPENING_GAP;
const paise = (price: number) => Math.round(price * 100) / 100;

/** Shares held after one day's actions for each share held before; 1 when none changes the count. */
export function sharesPerOldShare(actions: readonly CorporateAction[]): number {
  const announced = new Set(actions.map((a) => (a.description ?? "").replace(/\s+/g, " ").trim().toLowerCase()));
  return [...announced].reduce((shares, description) => shares * (parseAdjustmentRatio({ ex_date: "", description }) ?? 1), 1);
}

/**
 * The previous close on today's share basis, given the actions taking effect today. Null when
 * the opening price fits neither the old nor the adjusted close: no change shown is better
 * than a wrong one.
 */
export function adjustedPrevClose(prevClose: number | null, open: number | null, actions: readonly CorporateAction[]): number | null {
  const ratio = sharesPerOldShare(actions);
  if (ratio === 1 || prevClose === null || open === null) return prevClose;
  if (near(open, prevClose / ratio)) return paise(prevClose / ratio);
  return near(open, prevClose) ? prevClose : null;
}

type DailyBar = { trade_date: string; open: number | null; high: number | null; low: number | null; close: number; prev_close: number | null; volume: number | null };

/** Daily bars, oldest first, with every price before a bonus or split put on today's share basis. */
export function onTodaysShares<T extends DailyBar>(bars: readonly T[], actions: readonly CorporateAction[]): T[] {
  const exDates = [...new Set(actions.map((a) => a.ex_date))].sort();
  return exDates.reduce<T[]>((series, exDate) => {
    const onDay = actions.filter((a) => a.ex_date === exDate);
    const ratio = sharesPerOldShare(onDay);
    const at = series.findIndex((b) => b.trade_date >= exDate);
    if (ratio === 1 || at < 1) return series;
    const opening = series[at].open ?? series[at].close;
    if (!near(opening, series[at - 1].close / ratio)) return series;
    const price = (v: number | null) => (v === null ? null : v / ratio);
    return series.map((b, i) => {
      if (i > at) return b;
      if (i === at) return { ...b, prev_close: adjustedPrevClose(b.prev_close, opening, onDay) };
      return { ...b, open: price(b.open), high: price(b.high), low: price(b.low), close: b.close / ratio, prev_close: price(b.prev_close), volume: b.volume === null ? null : b.volume * ratio };
    });
  }, [...bars]);
}
