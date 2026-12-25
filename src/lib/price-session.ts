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

/** The session's date when the price was refreshed on a later day, null when the refresh time says it all. */
export function closedSession(stamp: string): string | null {
  const session = priceSession(stamp);
  return session === istDay(stamp) ? null : session;
}
