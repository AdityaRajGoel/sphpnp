// Companies new to a US exchange: the days' lists of forms since the last look, then the cover of each new prospectus.
import type { SyncObservation } from "../_shared/observation.ts";
import { dayUrl, daysListed, daysListUrls } from "../_shared/sec-insiders.ts";
import { allPages, store, type Db, type Outcome } from "../_shared/sync-store.ts";
import { filingUrl, listingForms, newListings, parseListing, type ListingForm, type UsListing, type UsListings } from "../_shared/us-listings.ts";
import { paced, read, readStart, readText } from "./reader.ts";

const REPORTS = "market_reports";
const LISTINGS = "us-listings", FORMS_READ = "us-listing-forms";
/** Shown for three months. A prospectus and its certificate count within 21 days of each other, so older forms can go. */
const DAYS_SHOWN = 92, FORM_DAYS_KEPT = 40;
const COVER_BYTES = 200_000;
const DAY_MS = 86_400_000;

type FormsRead = { until: string; forms: ListingForm[] };
const daysAgo = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

async function held<T>(db: Db, key: string): Promise<T | null> {
  const rows = await allPages<{ data: T }>((from, to) => db.from(REPORTS).select("data").eq("key", key).order("key").range(from, to));
  return rows[0]?.data ?? null;
}

/** The forms of the days after `since`, stopping before the first day whose list would not open. */
async function readLists(since: string, today: string): Promise<FormsRead & { failed: string[]; days: number }> {
  const folders = await Promise.all(daysListUrls(since, today).map(read));
  // 404: the first days of a quarter, before its folder is made.
  if (folders.some((f, i) => !f.body && !(f.status === 404 && i === folders.length - 1))) throw new Error(`the daily list answered ${folders.map((f) => f.status).join(", ")}`);
  const days = folders.flatMap((f) => daysListed(f.body)).filter((day) => day > since && day < today);
  const lists = new Map<string, ListingForm[]>();
  await paced(days, async (day) => {
    const { text } = await readText(dayUrl(day)).catch(() => ({ text: null }));
    if (text !== null) lists.set(day, listingForms(text));
  });
  const gap = days.findIndex((day) => !lists.has(day)), done = gap < 0 ? days : days.slice(0, gap);
  return { until: done.at(-1) ?? since, forms: done.flatMap((day) => lists.get(day)!), failed: gap < 0 ? [] : [`the list of ${days[gap]}`], days: days.length };
}

/** Each new prospectus's cover, and the companies whose cover would not open. */
async function readCovers(papers: readonly ListingForm[]): Promise<{ listings: UsListing[]; failed: string[]; unread: Set<number> }> {
  const listings: UsListing[] = [], failed: string[] = [], unread = new Set<number>();
  await paced(papers, async (paper) => {
    try { listings.push(parseListing(paper, await readStart(filingUrl(paper.path), COVER_BYTES))); } catch (err) { unread.add(paper.cik); failed.push(`${paper.name}: ${(err as Error).message}`); }
  });
  return { listings, failed, unread };
}

export async function syncListings(db: Db, observation: SyncObservation): Promise<Outcome> {
  const [before, shown] = await Promise.all([held<FormsRead>(db, FORMS_READ), held<UsListings>(db, LISTINGS)]);
  const today = daysAgo(0), oldest = daysAgo(DAYS_SHOWN);
  const lists = await readLists(before?.until ?? oldest, today);
  const forms = [...(before?.forms ?? []), ...lists.forms], known = new Set(shown?.listings.map((l) => l.cik));
  const covers = await readCovers(newListings(forms).filter((p) => !known.has(p.cik)));
  const listings = [...(shown?.listings ?? []), ...covers.listings].filter((l) => l.date >= oldest).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  // Counted back from the last day read, or a day that would not open could part a prospectus from its certificate.
  const keepFrom = new Date(Date.parse(lists.until) - FORM_DAYS_KEPT * DAY_MS).toISOString().slice(0, 10);
  const kept = forms.filter((f) => f.day >= keepFrom || (covers.unread.has(f.cik) && f.day >= oldest));
  // Three months without one listing has never happened: the lists have changed their shape.
  if (listings.length === 0) throw new Error("no new listing in three months of forms");
  const row = (key: string, data: UsListings | FormsRead) => ({ key, data, source: "sec", as_of: lists.until, fetched_at: new Date().toISOString() });
  const errors = await store(db, REPORTS, [row(LISTINGS, { listings, until: lists.until }), row(FORMS_READ, { until: lists.until, forms: kept })], "key", observation);
  return { written: covers.listings.length, failed: [...errors, ...lists.failed, ...covers.failed], wrapped: true, blocked: errors.length > 0 || (lists.days > 0 && lists.until === before?.until) };
}
