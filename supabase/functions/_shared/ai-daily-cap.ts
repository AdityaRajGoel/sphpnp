// A daily budget for AI provider calls, shared by every visitor.
//
// The per-IP limit (20 a minute) stops one browser hammering the endpoint, but
// not many addresses spread over a day, and every report, chat or assistant
// answer that misses the cache is a call against the providers' free quotas.
// This cap counts only those calls: a report already made today is served from
// ai_stock_reports before the cap is checked, so it always opens.
//
// Used by ai-stock-analysis (counting) and by the site (to say the limit was
// reached rather than "try again in a moment"). Pure: no Deno or browser APIs.

import { istDateKey } from "./report-cache.ts";

/**
 * Provider calls allowed per Indian calendar day, unless AI_DAILY_CAP says
 * otherwise. The busiest day before the cap (13 Dec 2026) had 15.
 */
export const DEFAULT_AI_DAILY_CAP = 100;

/** Marks the 429 that means the day's budget is spent, as opposed to the per-IP limit. */
export const DAILY_CAP_CODE = "daily_cap";

export const DAILY_CAP_MESSAGE =
  "Today's free AI research limit has been reached. It resets at midnight IST; reports already made today still open.";

const DAY_SECONDS = 86_400;
const IST_OFFSET_SECONDS = 5.5 * 60 * 60;

/** The cap from the environment: a positive whole number, else the default (a typo never means no cap). */
export function aiDailyCap(raw: string | undefined): number {
  const text = (raw ?? "").trim();
  return /^[1-9]\d{0,6}$/.test(text) ? Number(text) : DEFAULT_AI_DAILY_CAP;
}

/** The check_ai_rate_limit bucket for the Indian calendar day of `now`: a new count starts at midnight IST. */
export function aiDayBucket(now: Date): string {
  return `ai:day:${istDateKey(now)}`;
}

/** Seconds until the next midnight IST, for Retry-After (1 to 86,400). */
export function secondsUntilIstMidnight(now: Date): number {
  const istSeconds = Math.floor(now.getTime() / 1000) + IST_OFFSET_SECONDS;
  return DAY_SECONDS - (((istSeconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS);
}

/** The 429 body ai-stock-analysis returns once the day's budget is spent. */
export function dailyCapBody(): { success: false; code: string; error: string } {
  return { success: false, code: DAILY_CAP_CODE, error: DAILY_CAP_MESSAGE };
}
