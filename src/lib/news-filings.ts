import { supabase } from "@/integrations/supabase/client";
import { categoriseAnnouncement, type AnnouncementCategory } from "@/lib/announcement-category";
import { webHref } from "@/lib/stock-disclosures";
import { dedupeCalendarEvents } from "@/lib/calendar-events";
import type { CalendarEvent } from "@/lib/market-data";
import type { StockNewsItem } from "@/lib/stock-news";

/**
 * The per-stock "News and filings" timeline: NSE announcements, result filings (with their XBRL),
 * board meetings from the corporate calendar, and Google News headlines, merged newest first.
 * Everything is a link to the original; nothing here summarises a document.
 */

export type TimelineKind = AnnouncementCategory | "news";
export type TimelineLink = { label: "PDF" | "XBRL" | "Filing" | "Read"; url: string };
export type TimelineItem = {
  id: string;
  kind: TimelineKind;
  /** ISO instant, or a yyyy-mm-dd day when the source gives no time. */
  at: string;
  dateOnly: boolean;
  title: string;
  /** The exchange's own one-line description, when it gives one. */
  detail: string | null;
  source: string;
  links: TimelineLink[];
};

export type AnnouncementRow = { attachment_url: string; subject: string | null; detail: string | null; published_at: string | null };
export type ResultFilingRow = { xbrl_url: string; company: string; period: string | null; period_ended: string | null; is_consolidated: boolean | null; is_audited: boolean | null; published_at: string | null };

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
export const LOOKBACK_DAYS = 365;
const ANNOUNCEMENT_LIMIT = 400;
const DAY_MS = 86_400_000;

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const since = () => new Date(Date.now() - LOOKBACK_DAYS * DAY_MS).toISOString();

export const loadAnnouncements = (symbol: string) =>
  rows<AnnouncementRow>(table("nse_announcements").select("attachment_url,subject,detail,published_at").eq("symbol", symbol).gte("published_at", since()).order("published_at", { ascending: false }).limit(ANNOUNCEMENT_LIMIT));

/** Result filings carry the company's name, not its symbol: matched on the exact name, case ignored. */
export const loadResultFilings = (companyName: string) =>
  rows<ResultFilingRow>(table("nse_result_filings").select("xbrl_url,company,period,period_ended,is_consolidated,is_audited,published_at").ilike("company", companyName.replace(/[%_\\]/g, (c) => `\\${c}`)).gte("published_at", since()).order("published_at", { ascending: false }).limit(60));

export const loadCalendar = async (symbol: string) =>
  dedupeCalendarEvents(await rows<CalendarEvent>(table("corporate_calendar").select("event_key,symbol,company,event_date,purpose,detail,source").eq("symbol", symbol).gte("event_date", since().slice(0, 10)).order("event_date", { ascending: false }).limit(60)));

const pdfOrFiling = (url: string): TimelineLink["label"] => (/\.pdf(\?|$)/i.test(url) ? "PDF" : "Filing");

function link(label: TimelineLink["label"], url: string | null | undefined): TimelineLink[] {
  const href = webHref(url);
  return href ? [{ label, url: href }] : [];
}

export function announcementItems(rowsIn: AnnouncementRow[]): TimelineItem[] {
  return rowsIn.filter((r) => r.published_at).map((r) => ({
    id: `nse|${r.attachment_url}`, kind: categoriseAnnouncement(r.subject), at: r.published_at!, dateOnly: false,
    title: r.subject?.trim() || "Announcement", detail: r.detail?.trim() || null, source: "NSE", links: link(pdfOrFiling(r.attachment_url), r.attachment_url),
  }));
}

/** "Results Q2 FY27 (consolidated, audited)": the period text NSE gives, then the basis. */
export function resultTitle(r: Pick<ResultFilingRow, "period" | "period_ended" | "is_consolidated" | "is_audited">): string {
  const basis = [r.is_consolidated === null ? null : r.is_consolidated ? "consolidated" : "standalone", r.is_audited === null ? null : r.is_audited ? "audited" : "unaudited"].filter(Boolean).join(", ");
  const period = r.period?.trim() || (r.period_ended ? `period ended ${r.period_ended}` : "");
  return ["Financial results", period].filter(Boolean).join(": ") + (basis ? ` (${basis})` : "");
}

export function resultItems(rowsIn: ResultFilingRow[]): TimelineItem[] {
  return rowsIn.filter((r) => r.published_at).map((r) => ({
    id: `nse-xbrl|${r.xbrl_url}`, kind: "results", at: r.published_at!, dateOnly: false,
    title: resultTitle(r), detail: null, source: "NSE", links: link("XBRL", r.xbrl_url),
  }));
}

/** A calendar entry is a board meeting the exchange was told of; its date is a day, not an instant. */
export function calendarItems(events: CalendarEvent[]): TimelineItem[] {
  return events.map((e) => ({
    id: `cal|${e.event_key}`, kind: "board", at: e.event_date, dateOnly: true,
    title: `Board meeting: ${e.purpose}`, detail: e.detail, source: e.source === "bse" ? "BSE" : "NSE", links: [],
  }));
}

/** Headline, publisher and link only. */
export function newsItems(items: StockNewsItem[]): TimelineItem[] {
  return items.flatMap((n) => {
    const href = webHref(n.url);
    if (!href || !n.published_at) return [];
    return [{ id: `news|${href}`, kind: "news" as const, at: n.published_at, dateOnly: false, title: n.title, detail: null, source: n.source || "News", links: [{ label: "Read" as const, url: href }] }];
  });
}

const sortKey = (i: TimelineItem) => (i.dateOnly ? Date.parse(`${i.at}T12:00:00+05:30`) : Date.parse(i.at));

/** One list, newest first; an item that repeats an id (source plus url) is kept once. */
export function mergeTimeline(...lists: TimelineItem[][]): TimelineItem[] {
  const seen = new Map<string, TimelineItem>();
  for (const item of lists.flat()) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()].filter((i) => !Number.isNaN(sortKey(i))).sort((a, b) => sortKey(b) - sortKey(a));
}

/** Items of each kind present, for the filter chips. */
export function countByKind(items: TimelineItem[]): Map<TimelineKind, number> {
  const out = new Map<TimelineKind, number>();
  for (const i of items) out.set(i.kind, (out.get(i.kind) ?? 0) + 1);
  return out;
}
