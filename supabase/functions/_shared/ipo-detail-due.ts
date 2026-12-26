// Which IPO pages sync-ipo-details reads next. Pure, so the rules are unit tested.
import { deriveIpoStatus, istDate } from "./ipo-status.ts";
import type { IpoStatus } from "./ipo-parse.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** A live issue's page changes (anchor book, dates); refresh it this often. */
export const LIVE_REFRESH_HOURS = 12;
/**
 * An issue taking bids is re-read on every run (the workflow runs three times
 * a trading day) - its subscription multiple moves by the hour.
 */
export const OPEN_REFRESH_HOURS = 3;
/** Listed issues stay in scope this long for their final details. */
export const LISTED_WINDOW_DAYS = 30;
/** A page read on or before its listing day is read once more after it, for the listing-day table. */
export const LISTING_REREAD_DAYS = 120;
/** An older listing whose page could not be read is tried again after this long. */
export const BACKFILL_RETRY_DAYS = 7;

export type DetailRow = {
  status: IpoStatus;
  open_date: string | null; close_date: string | null; listing_date: string | null;
  details_fetched_at: string | null; details_attempted_at: string | null;
  subscription_as_of: string | null; news_fetched_at: string | null;
};

const daysAgo = (days: number, now: number) => new Date(now - days * DAY_MS).toISOString().slice(0, 10);

/** Read on or before listing day, so without the listing-day table: due once more from the next day. */
export function readBeforeListing(row: DetailRow, now = Date.now()): boolean {
  return Boolean(row.listing_date && row.details_fetched_at && row.listing_date < istDate(new Date(now)) &&
    row.listing_date >= daysAgo(LISTING_REREAD_DAYS, now) &&
    istDate(new Date(row.details_fetched_at)) <= row.listing_date);
}

/**
 * Listed longer ago than the window and never read. The catalogue gained 146 such
 * issues after they had listed (SBI Funds, Zetwerk), and the window alone kept
 * them out for good: their pages had no lot size, registrar or financials.
 */
export function isBackfill(row: DetailRow, now = Date.now()): boolean {
  const listedOn = row.listing_date ?? row.close_date;
  return deriveIpoStatus(row, row.status, istDate(new Date(now))) === "listed" && !row.details_fetched_at &&
    listedOn !== null && listedOn < daysAgo(LISTED_WINDOW_DAYS, now);
}

export function isDetailDue(row: DetailRow, force = false, now = Date.now()): boolean {
  const attempted = row.details_attempted_at ? Date.parse(row.details_attempted_at) : 0;
  const olderThan = (hours: number) => force || attempted < now - hours * HOUR_MS;
  const status = deriveIpoStatus(row, row.status, istDate(new Date(now)));
  if (status !== "listed") return olderThan(status === "open" ? OPEN_REFRESH_HOURS : LIVE_REFRESH_HOURS);
  if (readBeforeListing(row, now)) return olderThan(LIVE_REFRESH_HOURS);
  if (isBackfill(row, now)) return olderThan(BACKFILL_RETRY_DAYS * 24);
  const listedOn = row.listing_date ?? row.close_date;
  // Read until the page, its final subscription and its news are stored.
  const incomplete = !row.details_fetched_at || !row.subscription_as_of || !row.news_fetched_at;
  return incomplete && olderThan(LIVE_REFRESH_HOURS) && (!listedOn || listedOn >= daysAgo(LISTED_WINDOW_DAYS, now));
}
