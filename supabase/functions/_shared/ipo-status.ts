// An IPO's status, decided by its calendar first and a source's label second.
//
// The dates are the facts: an issue opens on open_date, stops taking bids after
// close_date and lists on listing_date. A status LABEL is only what one website
// last printed next to the name, and the sources are uneven about it:
// Chittorgarh carries the year's whole catalogue with dates but no label, and
// IPO Watch and InvestorGain drop an issue once it lists. Reconciling labels
// alone therefore left every Chittorgarh-only issue on the default "upcoming"
// forever - 70 of 113 stored IPOs, some closed since April.
//
// Imported by sync-ipos (so the stored status is right) and by fetch-ipos (so
// it stays right between syncs - an issue that closes on a Sunday must not read
// "open" until Monday's run).

import type { IpoStatus } from "./ipo-parse.ts";

/** Lifecycle order. An issue only ever moves forward through these. */
const LIFECYCLE: Record<IpoStatus, number> = { upcoming: 0, open: 1, closed: 2, listed: 3 };

/**
 * Days after close_date past which an issue with no recorded listing date is
 * taken as listed. SEBI's T+3 timeline lists an issue three working days after
 * it closes; seven calendar days covers a weekend plus a holiday. Beyond that a
 * missing listing date means the source never recorded one, not that the issue
 * is still waiting to list.
 */
const LISTED_AFTER_CLOSE_DAYS = 7;

export type IpoDates = {
  open_date: string | null;
  close_date: string | null;
  listing_date: string | null;
};

/** The later of two statuses in the lifecycle. */
export function advanceStatus(a: IpoStatus, b: IpoStatus): IpoStatus {
  return LIFECYCLE[a] >= LIFECYCLE[b] ? a : b;
}

/** Today's date in India as YYYY-MM-DD - the calendar IPO dates are written in. */
export function istDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

const addDays = (isoDate: string, days: number): string => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** What the calendar alone says, or null when there are no dates to go on. */
function statusFromDates(ipo: IpoDates, today: string): IpoStatus | null {
  if (ipo.listing_date && ipo.listing_date <= today) return "listed";
  if (ipo.close_date && ipo.close_date < today) {
    return addDays(ipo.close_date, LISTED_AFTER_CLOSE_DAYS) < today ? "listed" : "closed";
  }
  if (ipo.open_date && ipo.open_date <= today) return "open";
  if (ipo.open_date) return "upcoming";
  return null;
}

/**
 * The status to show for an issue today.
 *
 * Dates decide, and a label may only move the answer FORWARD: a GMP site that
 * already reports an issue listed is believed even before a listing date is
 * published, but a stale "open" can never pull a listed issue back. With no
 * dates at all the label is all there is.
 *
 * `today` is an ISO date in IST; ISO dates compare correctly as strings.
 */
export function deriveIpoStatus(ipo: IpoDates, label: IpoStatus, today: string): IpoStatus {
  const fromDates = statusFromDates(ipo, today);
  return fromDates === null ? label : advanceStatus(fromDates, label);
}

// The sources sync Monday to Saturday, so the longest normal gap is ~1.6 days.
export const ORPHAN_AFTER_MS = 3 * 86_400_000;

/**
 * A row no source has reported for days, with no dates to place it: a misspelt
 * or since-renamed duplicate ("Bonfigloli Transmissions" beside Bonfiglioli,
 * Oct 2026). It keeps its own page but is never listed as open or upcoming.
 */
export function isOrphanIpo(ipo: { status: IpoStatus; open_date: string | null; data_as_of: string }, now = Date.now()): boolean {
  return ipo.status !== "listed" && ipo.open_date === null && Date.parse(ipo.data_as_of) <= now - ORPHAN_AFTER_MS;
}

/** Long enough for a list that is down for a run or two, short enough to act before a postponed issue's first day. */
const DROPPED_AFTER_MS = 30 * 3_600_000;
/** No list has carried the issue for over a day. */
export const isOffTheLists = (dataAsOf: string | null, now: Date = new Date()): boolean => dataAsOf !== null && now.getTime() - Date.parse(dataAsOf) > DROPPED_AFTER_MS;
export type SeenIpo = { slug: string; open_date: string | null; data_as_of: string | null };

/**
 * Issues both lists stopped carrying before they were due to open. They were postponed or withdrawn,
 * so their dates no longer stand: Utazzo Services, put off on 24 Dec 2026, went on to read "closed"
 * and "lists on 4 January". One the exchange has on record (`onExchange`) did open, whatever the lists say.
 */
export function droppedBeforeOpening(stored: readonly SeenIpo[], seen: ReadonlySet<string>, onExchange: ReadonlySet<string>, now: Date = new Date()): string[] {
  return stored.filter((ipo) => ipo.open_date && ipo.data_as_of && !seen.has(ipo.slug) && !onExchange.has(ipo.slug)
    && isOffTheLists(ipo.data_as_of, now) && istDate(new Date(ipo.data_as_of)) < ipo.open_date).map((ipo) => ipo.slug);
}
