import { istDay, shortDay } from "@/lib/ist";
import { nseMarketStatus } from "@/lib/market-holidays";

/** The NSE session a price stamped at `stamp` belongs to: that day's once it has opened, otherwise the one before. */
export const priceSession = (stamp: string): string => nseMarketStatus(new Date(stamp)).lastTradingDate;

/**
 * When a day change happened: "today", or "on 24 Dec". Prices refresh on weekends, holidays
 * and before the open too, so the refresh time alone called the last session's move today's.
 */
export function changeWhen(stamp: string | null, now: Date = new Date()): string {
  if (!stamp) return "today";
  const session = priceSession(stamp);
  return session === istDay(now.toISOString()) ? "today" : `on ${shortDay(session)}`;
}

/** The rows whose price is from the newest session among them, and when that was: a list ranked by the day's change must not mix two days. */
export function newestSession<T extends { updated_at: string }>(rows: T[], now: Date = new Date()): { rows: T[]; when: string } {
  // Thousands of rows share a handful of refresh times.
  const sessions = new Map([...new Set(rows.map((r) => r.updated_at))].filter((stamp) => Number.isFinite(Date.parse(stamp))).map((stamp) => [stamp, priceSession(stamp)]));
  const newest = [...sessions.values()].sort().at(-1);
  if (!newest) return { rows, when: changeWhen(null, now) };
  return { rows: rows.filter((r) => sessions.get(r.updated_at) === newest), when: newest === istDay(now.toISOString()) ? "today" : `on ${shortDay(newest)}` };
}

/** The session's date when the price was refreshed on a later day, null when the refresh time says it all. */
export function closedSession(stamp: string): string | null {
  const session = priceSession(stamp);
  return session === istDay(stamp) ? null : session;
}
