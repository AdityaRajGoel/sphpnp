import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_TAG, categoriseAnnouncement, filterBySubject, type AnnouncementCategory } from "@/lib/announcement-category";
import { istDay } from "@/lib/ist";
import type { TimelineLink } from "@/lib/news-filings";
import { webHref } from "@/lib/stock-disclosures";

/**
 * The /updates hub: one market-wide feed from NSE and BSE company filings plus RBI, SEBI and NSE circulars.
 * Official sources only; every item is a link to the original, with no body text. Each stream is read with
 * its own filters and merged here, newest first.
 */

export type HubSource = "nse" | "bse" | "sebi" | "rbi";
export type HubType = "all" | "filings" | "regulators" | Exclude<AnnouncementCategory, "routine">;
export type HubPeriod = "today" | "7d" | "30d" | "all";
export type HubFilters = { source: HubSource | "all"; type: HubType; stock: string; q: string; period: HubPeriod; routine: boolean; page: number };
export type HubItem = {
  key: string; source: HubSource; tag: string; at: string; symbol: string | null; company: string | null; title: string;
  links: TimelineLink[]; /** Other exchanges that filed the same event. */ alsoOn: HubSource[];
};

export const HUB_PAGE_SIZE = 40;
/** PostgREST answers at most 1,000 rows a request: page n reads (n+1) x 40 from each stream, so the last page is 24. */
export const HUB_MAX_PAGE = 24;
/** How many rows of a stream the server counts before it guesses (PostgREST's db-max-rows). */
const COUNTED = 1_000;
/** "340", or "over 1,000" where the number is a guess. */
export const totalLabel = (total: number): string => (total > COUNTED ? `over ${COUNTED.toLocaleString("en-IN")}` : total.toLocaleString("en-IN"));
export const SOURCE_NAME: Record<HubSource, string> = { nse: "NSE", bse: "BSE", sebi: "SEBI", rbi: "RBI" };
export const SOURCE_FULL: Record<HubSource, string> = { nse: "National Stock Exchange", bse: "BSE (Bombay Stock Exchange)", sebi: "Securities and Exchange Board of India", rbi: "Reserve Bank of India" };
export const DEFAULT_FILTERS: HubFilters = { source: "all", type: "all", stock: "", q: "", period: "30d", routine: false, page: 0 };

const SOURCES: HubSource[] = ["nse", "bse", "sebi", "rbi"];
const PERIODS: HubPeriod[] = ["today", "7d", "30d", "all"];
const TYPES: HubType[] = ["all", "filings", "regulators", "results", "concall", "presentation", "board", "action", "insider", "rating", "other"];
const DAY_MS = 86_400_000;

/** Filters from a URL's query string; anything unrecognised falls back to the default. */
export function filtersFromParams(p: URLSearchParams): HubFilters {
  const pick = <T extends string>(v: string | null, ok: readonly T[], fallback: T): T => (ok.includes(v as T) ? (v as T) : fallback);
  const stock = (p.get("stock") ?? "").toUpperCase();
  return {
    source: pick(p.get("source"), ["all", ...SOURCES] as const, "all"),
    type: pick(p.get("type"), TYPES, "all"),
    stock: /^[A-Z0-9&-]{1,20}$/.test(stock) ? stock : "",
    q: (p.get("q") ?? "").slice(0, 60),
    period: pick(p.get("period"), PERIODS, DEFAULT_FILTERS.period),
    routine: p.get("routine") === "1",
    page: Math.min(HUB_MAX_PAGE, Math.max(0, Number(p.get("page") ?? 0) || 0)),
  };
}

/** What the page's loader asks of each stream, from the filters: which streams run at all. */
export function activeStreams(f: HubFilters): { nse: boolean; bse: boolean; regulatory: boolean } {
  const filings = f.type !== "regulators";
  const regulators = f.type === "all" || f.type === "regulators";
  return {
    nse: filings && (f.source === "all" || f.source === "nse"),
    bse: filings && (f.source === "all" || f.source === "bse"),
    // A stock filter leaves out regulator notices: they are not filed against a company.
    regulatory: regulators && !f.stock && f.source !== "bse",
  };
}

export function periodStart(period: HubPeriod, now = Date.now()): string | null {
  if (period === "all") return null;
  if (period === "today") return new Date(`${istDay(new Date(now).toISOString())}T00:00:00+05:30`).toISOString();
  return new Date(now - (period === "7d" ? 7 : 30) * DAY_MS).toISOString();
}

/** The user's text as a plain substring for ilike: wildcards and PostgREST separators removed. */
export const searchText = (q: string) => q.replace(/[%_,()*\\"]/g, " ").replace(/\s+/g, " ").trim();

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
type Chain = ReturnType<ReturnType<typeof table>["select"]>;
type Stream = { items: HubItem[]; count: number };

/** Narrowing shared by the two filings streams. */
function filingsQuery(base: Chain, f: HubFilters): Chain {
  let q = base.not("published_at", "is", null);
  const since = periodStart(f.period);
  if (since) q = q.gte("published_at", since);
  if (f.stock) q = q.eq("symbol", f.stock);
  const text = searchText(f.q);
  if (text) q = q.ilike("subject", `%${text}%`);
  const category = f.type === "all" || f.type === "filings" ? null : (f.type as AnnouncementCategory);
  return filterBySubject(q as never, category, f.routine) as unknown as Chain;
}

async function run(query: PromiseLike<{ data: unknown; error: { message: string } | null; count: number | null }>): Promise<{ rows: Record<string, unknown>[]; count: number }> {
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as Record<string, unknown>[], count: count ?? 0 };
}

/** Exact up to COUNTED rows, a guess above: counting a month of filings through the subject filters took over a second. */
const COUNT = { count: "estimated" } as const;
/** The order the index keeps. Asked for undated rows first, the database sorted the whole month instead. */
const NEWEST = { ascending: false, nullsFirst: false } as const;

const link = (label: TimelineLink["label"], url: unknown): TimelineLink[] => {
  const href = typeof url === "string" ? webHref(url) : undefined;
  return href ? [{ label, url: href }] : [];
};
const pdfOrFiling = (url: unknown): TimelineLink["label"] => (typeof url === "string" && /\.pdf(\?|$)/i.test(url) ? "PDF" : "Filing");

async function nseStream(f: HubFilters, n: number): Promise<Stream> {
  const { rows, count } = await run(filingsQuery(table("nse_announcements").select("attachment_url,symbol,company,subject,published_at", COUNT), f).order("published_at", NEWEST).range(0, n - 1) as never);
  return {
    count,
    items: rows.map((r) => ({
      key: `nse|${r.attachment_url}`, source: "nse" as const, tag: CATEGORY_TAG[categoriseAnnouncement(r.subject as string)], at: r.published_at as string,
      symbol: (r.symbol as string | null) ?? null, company: (r.company as string | null) ?? null, title: ((r.subject as string | null) ?? "Announcement").trim(),
      links: link(pdfOrFiling(r.attachment_url), r.attachment_url), alsoOn: [],
    })),
  };
}

async function bseStream(f: HubFilters, n: number): Promise<Stream> {
  const { rows, count } = await run(filingsQuery(table("bse_announcements").select("news_id,symbol,subject,attachment_url,published_at", COUNT), f).order("published_at", NEWEST).range(0, n - 1) as never);
  return {
    count,
    items: rows.map((r) => ({
      key: `bse|${r.news_id}`, source: "bse" as const, tag: CATEGORY_TAG[categoriseAnnouncement(r.subject as string)], at: r.published_at as string,
      symbol: (r.symbol as string | null) ?? null, company: null, title: String(r.subject ?? "Announcement").trim(),
      links: link(pdfOrFiling(r.attachment_url), r.attachment_url), alsoOn: [],
    })),
  };
}

async function regulatoryStream(f: HubFilters, n: number): Promise<Stream> {
  let q = table("regulatory_updates").select("source,url,title,category,published_at", { count: "exact" });
  if (f.source !== "all") q = q.eq("source", f.source);
  const since = periodStart(f.period);
  if (since) q = q.gte("published_at", since);
  const text = searchText(f.q);
  if (text) q = q.ilike("title", `%${text}%`);
  const { rows, count } = await run(q.order("published_at", { ascending: false }).range(0, n - 1) as never);
  return {
    count,
    items: rows.map((r) => ({
      key: `${r.source}|${r.url}`, source: r.source as HubSource, tag: String(r.category ?? "Notice"), at: r.published_at as string, symbol: null, company: null,
      title: String(r.title), links: link("Read", r.url), alsoOn: [],
    })),
  };
}

/** Events the exchanges both report: one row each, however many exchanges filed it. */
const SAME_EVENT: ReadonlySet<string> = new Set(["Results", "Concall", "Presentation", "Board meeting"]);

/** De-duplicates on (source, url), then folds an NSE/BSE pair for the same stock, day and event into one row marked "also on". */
export function collapseItems(items: HubItem[]): HubItem[] {
  const unique = [...new Map(items.map((i) => [i.key, i])).values()];
  const out: HubItem[] = [];
  const byEvent = new Map<string, number>();
  for (const i of unique.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.source === "nse" ? -1 : 1))) {
    const event = i.symbol && SAME_EVENT.has(i.tag) && (i.source === "nse" || i.source === "bse") ? `${i.symbol}|${istDay(i.at)}|${i.tag}` : null;
    const seen = event ? byEvent.get(event) : undefined;
    if (event && seen !== undefined && out[seen].source !== i.source && !out[seen].alsoOn.includes(i.source)) {
      // NSE is the primary row whichever came first; the other exchange becomes "also on".
      const [main, other] = out[seen].source === "nse" ? [out[seen], i] : [i, out[seen]];
      out[seen] = { ...main, alsoOn: [...main.alsoOn, other.source as HubSource], links: [...main.links, ...other.links.filter((l) => !main.links.some((m) => m.url === l.url))] };
      continue;
    }
    if (event && seen === undefined) byEvent.set(event, out.length);
    out.push(i);
  }
  return out;
}

export type HubResult = { items: HubItem[]; total: number; failed: HubSource[] };

/** One page of the feed. A stream that fails is reported and left out, so one source down does not blank the page. */
export async function loadHub(f: HubFilters): Promise<HubResult> {
  const on = activeStreams(f);
  const n = (f.page + 1) * HUB_PAGE_SIZE;
  const jobs: { label: HubSource; run: Promise<Stream> }[] = [
    ...(on.nse ? [{ label: "nse" as const, run: nseStream(f, n) }] : []),
    ...(on.bse ? [{ label: "bse" as const, run: bseStream(f, n) }] : []),
    ...(on.regulatory ? [{ label: "sebi" as const, run: regulatoryStream(f, n) }] : []),
  ];
  const settled = await Promise.allSettled(jobs.map((j) => j.run));
  const failed = jobs.filter((_, i) => settled[i].status === "rejected").map((j) => j.label);
  if (jobs.length > 0 && failed.length === jobs.length) throw new Error("every source failed");
  const streams = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  const merged = collapseItems(streams.flatMap((s) => s.items));
  return {
    items: merged.slice(f.page * HUB_PAGE_SIZE, n),
    total: streams.reduce((a, s) => a + s.count, 0),
    failed,
  };
}
