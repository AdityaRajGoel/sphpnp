// Fetches Chittorgarh's page for each live IPO and stores everything on it:
// minimum investment per category, timetable, registrar, lead managers, issue
// structure, financials, KPIs, valuation, shareholding, objects of the issue.
//
// Trigger: GitHub Actions (.github/workflows/ipo-details-sync.yml), after the
// browser sync has refreshed the catalogue and its detail links.
// Protected by SYNC_SECRET; writes use the service-role key.
//
// Direct fetch first. A page the direct fetch cannot read - refused, timed
// out, or missing its "IPO Details" section - is retried once through Apify's
// RAG Web Browser actor, which fetches through Apify's own network. Apify is
// metered (the account is on the free $5/month tier), so it is only ever the
// fallback and is capped per run.

import { createClient } from "npm:@supabase/supabase-js@2";
import { detailDocuments, parseChittorgarhDetail, parseChittorgarhSubscription, subscriptionUrl, type IpoDetail, type IpoDocument, type IpoSubscription } from "../_shared/ipo-detail.ts";
import { ipoNewsQuery, parseGoogleNewsRss, type NewsItem } from "../_shared/google-news.ts";
import { CHITTORGARH_ISSUE_URL } from "../_shared/ipo-parse.ts";
import { deriveIpoStatus, istDate } from "../_shared/ipo-status.ts";
import { listingFigures, peerListings } from "../_shared/ipo-listing-day.ts";
import type { DetailSection } from "../_shared/ipo-detail.ts";
import { publishableSections } from "../_shared/ipo-publication.ts";
import { allPages } from "../_shared/paging.ts";

/** Pages per run. Each direct fetch is ~1s plus pacing; an Apify fallback ~10s. */
const BATCH_SIZE = Number(Deno.env.get("IPO_DETAILS_BATCH_SIZE") ?? "20");
/** Apify fallbacks per run - bounded by the run's time budget and the account's credit. */
const APIFY_MAX_PER_RUN = Number(Deno.env.get("IPO_DETAILS_APIFY_MAX") ?? "4");
/** A live issue's page changes (anchor book, dates); refresh it this often. */
const LIVE_REFRESH_HOURS = 12;
/**
 * An issue taking bids is re-read on every run (the workflow runs three times
 * a trading day) - its subscription multiple moves by the hour.
 */
const OPEN_REFRESH_HOURS = 3;
/** Listed issues stay in scope this long for their final details. */
const LISTED_WINDOW_DAYS = 30;
/** A page read on or before its listing day is read once more after it, for the listing-day table. */
const LISTING_REREAD_DAYS = 120;
/** How far back listing figures are worked out: a year of listings, and the pages naming them. */
const LISTING_FIGURES_DAYS = 400;
const RUN_BUDGET_MS = 110_000;
const PACING_MS = 800;

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-IN,en;q=0.9",
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Row = {
  id: string; slug: string; name: string; status: "upcoming" | "open" | "closed" | "listed";
  detail_url: string | null; open_date: string | null; close_date: string | null; listing_date: string | null;
  registrar: string | null; allotment_date: string | null;
  lot_size: number | null; price_band_max: number | null;
  details_fetched_at: string | null; details_attempted_at: string | null;
  subscription_as_of: string | null;
  news_fetched_at: string | null;
};

/** A parse that found the issue's own sections, or a reason it did not. */
const usable = (detail: IpoDetail): string | null =>
  detail.sections.some((s) => s.title === "IPO Details") ? null : "page has no IPO Details section";

/** A page's HTML, fetched directly as a browser would. */
async function fetchDirect(url: string): Promise<{ html: string } | { reason: string }> {
  try {
    const response = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return { reason: `HTTP ${response.status}` };
    return { html: await response.text() };
  } catch (error) {
    return { reason: error instanceof Error ? error.message : String(error) };
  }
}

/** A page's HTML through Apify's RAG Web Browser - the fallback when the direct fetch is refused. */
async function fetchViaApify(url: string, token: string): Promise<{ html: string } | { reason: string }> {
  try {
    const response = await fetch(
      `https://api.apify.com/v2/acts/apify~rag-web-browser/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=60`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: url, outputFormats: ["html"], scrapingTool: "raw-http", maxResults: 1 }),
        signal: AbortSignal.timeout(70_000),
      },
    );
    if (!response.ok) return { reason: `Apify HTTP ${response.status}: ${(await response.text()).slice(0, 160)}` };
    const items = await response.json() as { html?: string; crawl?: { httpStatusCode?: number } }[];
    const html = items[0]?.html;
    return html ? { html } : { reason: `Apify returned no HTML (page status ${items[0]?.crawl?.httpStatusCode ?? "unknown"})` };
  } catch (error) {
    return { reason: `Apify: ${error instanceof Error ? error.message : String(error)}` };
  }
}

type ParsedPage = { detail: IpoDetail; documents: IpoDocument[] };

/** The issue page parsed, with its offer documents, or why it could not be. */
function parseDetail(result: { html: string } | { reason: string }, via = ""): ParsedPage | { reason: string } {
  if ("reason" in result) return result;
  const detail = parseChittorgarhDetail(result.html);
  const problem = usable(detail);
  return problem ? { reason: `${via}${problem}` } : { detail, documents: detailDocuments(result.html) };
}

/**
 * The company's recent coverage from Google News' RSS search. A failure costs
 * only the news - never the issue page it rides along with.
 */
async function fetchNews(name: string): Promise<NewsItem[] | null> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(ipoNewsQuery(name))}&hl=en-IN&gl=IN&ceid=IN:en`;
    const response = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    return parseGoogleNewsRss(await response.text(), name);
  } catch {
    return null;
  }
}

/** Subscription columns; empty until bidding opens, and never written as zeros. */
function subscriptionUpdate(sub: IpoSubscription | null): Record<string, unknown> {
  if (!sub) return {};
  const update: Record<string, unknown> = { subscription_categories: sub.categories };
  const set = (column: string, value: number | string | null) => { if (value !== null) update[column] = value; };
  set("subscription_total", sub.total);
  set("subscription_qib", sub.qib);
  set("subscription_nii", sub.nii);
  set("subscription_retail", sub.retail);
  set("subscription_employee", sub.employee);
  set("subscription_as_of", sub.as_of);
  return update;
}

/**
 * The columns this page fills. Values the page did not give are omitted, never
 * written as null, so a thinner page cannot erase what an earlier one said.
 * Issue dates already on the row (from the catalogue sync) are kept; the page
 * only fills the ones missing, plus the steps only it publishes.
 */
function updateFor(row: Row, detail: IpoDetail, source: string, now: string): Record<string, unknown> {
  const f = detail.facts;
  const update: Record<string, unknown> = {
    details: { sections: publishableSections(detail.sections) },
    details_source: source,
    details_fetched_at: now,
    details_attempted_at: now,
    details_error: null,
  };
  const set = (column: string, value: unknown) => {
    if (value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0)) update[column] = value;
  };
  if (f.min_investment) {
    set("min_investment", f.min_investment.amount);
    set("min_investment_lots", f.min_investment.lots);
    set("min_investment_shares", f.min_investment.shares);
    set("min_investment_category", f.min_investment.category);
  }
  set("face_value", f.face_value);
  set("issue_type", f.issue_type);
  set("sale_type", f.sale_type);
  set("listing_exchanges", f.listing_exchanges);
  set("fresh_issue_crore", f.fresh_issue_crore);
  set("ofs_crore", f.ofs_crore);
  set("refund_date", f.refund_date);
  set("credit_date", f.credit_date);
  set("lead_managers", f.lead_managers);
  set("promoter_holding_pre", f.promoter_holding_pre);
  set("promoter_holding_post", f.promoter_holding_post);
  set("allotment_date", f.allotment_date);
  set("registrar", f.registrar);
  if (row.lot_size === null) set("lot_size", f.lot_size);
  if (row.price_band_max === null) {
    set("price_band_min", f.price_band_min);
    set("price_band_max", f.price_band_max);
  }
  if (!row.open_date) set("open_date", f.open_date);
  if (!row.close_date) set("close_date", f.close_date);
  if (!row.listing_date) set("listing_date", f.listing_date);
  return update;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // {"force": true} ignores the refresh intervals - for a manual run that must
  // pick up a change now. The batch size and the Apify cap still apply.
  const force = ((await req.json().catch(() => ({}))) as { force?: unknown }).force === true;
  const apifyToken = Deno.env.get("APIFY_API_KEY") ?? null;

  const { data, error } = await supabase.from("ipos").select(
    "id,slug,name,status,detail_url,open_date,close_date,listing_date,registrar,allotment_date,lot_size,price_band_max,details_fetched_at,details_attempted_at,subscription_as_of,news_fetched_at",
  ).not("detail_url", "is", null);
  if (error) return json({ error: error.message }, 500);

  const today = istDate();
  const listedCutoff = new Date(Date.now() - LISTED_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
  const rereadCutoff = new Date(Date.now() - LISTING_REREAD_DAYS * 86_400_000).toISOString().slice(0, 10);
  // Read on or before listing day, so without the listing-day table: due once more from the next day.
  const readBeforeListing = (row: Row) =>
    Boolean(row.listing_date && row.details_fetched_at && row.listing_date < today && row.listing_date >= rereadCutoff &&
      istDate(new Date(row.details_fetched_at)) <= row.listing_date);
  const liveCutoff = force ? Infinity : Date.now() - LIVE_REFRESH_HOURS * 3_600_000;
  const openCutoff = force ? Infinity : Date.now() - OPEN_REFRESH_HOURS * 3_600_000;

  // Due: live issues whose page is older than LIVE_REFRESH_HOURS, and issues
  // listed within LISTED_WINDOW_DAYS that have never been read. Stalest first.
  const due = ((data ?? []) as Row[])
    .filter((row) => row.detail_url && CHITTORGARH_ISSUE_URL.test(row.detail_url))
    .filter((row) => {
      const status = deriveIpoStatus(row, row.status, today);
      const attempted = row.details_attempted_at ? Date.parse(row.details_attempted_at) : 0;
      if (status === "listed") {
        const listedOn = row.listing_date ?? row.close_date;
        // Read until the page, its final subscription and its news are stored.
        const incomplete = !row.details_fetched_at || !row.subscription_as_of || !row.news_fetched_at;
        if (readBeforeListing(row)) return attempted < liveCutoff;
        return incomplete && attempted < liveCutoff && (!listedOn || listedOn >= listedCutoff);
      }
      return attempted < (status === "open" ? openCutoff : liveCutoff);
    })
    // Live issues before listed ones - a visitor deciding whether to apply needs
    // the minimum investment now; a listing's page is history. Then stalest first.
    // Under force every issue is due, so live-first would re-read the same live
    // issues on every run and never reach a listed one; stalest-first alone
    // then walks the whole list across runs.
    .sort((a, b) =>
      (force ? 0 : Number(deriveIpoStatus(a, a.status, today) === "listed") - Number(deriveIpoStatus(b, b.status, today) === "listed")) ||
      (a.details_attempted_at ?? "").localeCompare(b.details_attempted_at ?? ""))
    .slice(0, BATCH_SIZE);

  const started = Date.now();
  const failedDirect: Row[] = [];
  const failures: { slug: string; reason: string }[] = [];
  let fetched = 0;
  let viaApify = 0;
  let writeErrors = 0;

  let subscriptions = 0;
  let newsStored = 0;
  const store = async (row: Row, page: ParsedPage, source: string) => {
    const { detail, documents } = page;
    // Subscription exists once bidding opens. Read directly only: it is one
    // extra page per issue, and a miss is retried on the next run anyway.
    let subscription: IpoSubscription | null = null;
    const subUrl = subscriptionUrl(row.detail_url!);
    if (subUrl && deriveIpoStatus(row, row.status, today) !== "upcoming") {
      const page = await fetchDirect(subUrl);
      if ("html" in page) subscription = parseChittorgarhSubscription(page.html);
      if (subscription) subscriptions++;
      await sleep(PACING_MS);
    }
    const news = await fetchNews(row.name);
    if (news) newsStored++;
    const docUpdate: Record<string, unknown> = {};
    if (documents.length > 0) {
      docUpdate.documents = documents;
      const rhp = documents.find((d) => d.kind === "rhp");
      const drhp = documents.find((d) => d.kind === "drhp");
      if (rhp) docUpdate.rhp_url = rhp.url;
      if (drhp) docUpdate.drhp_url = drhp.url;
    }
    const update = {
      ...updateFor(row, detail, source, new Date().toISOString()),
      ...subscriptionUpdate(subscription),
      ...docUpdate,
      // Kept as the last good list when a fetch fails, rather than emptied.
      ...(news ? { news, news_fetched_at: new Date().toISOString() } : {}),
    };
    const { error: upErr } = await supabase.from("ipos").update(update).eq("id", row.id);
    if (upErr) {
      writeErrors++;
      failures.push({ slug: row.slug, reason: `write: ${upErr.message}` });
      return;
    }
    fetched++;
  };
  const recordFailure = async (row: Row, reason: string) => {
    failures.push({ slug: row.slug, reason });
    await supabase.from("ipos").update({ details_attempted_at: new Date().toISOString(), details_error: reason }).eq("id", row.id);
  };

  for (const row of due) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const result = parseDetail(await fetchDirect(row.detail_url!));
    if ("detail" in result) await store(row, result, "chittorgarh");
    else failedDirect.push(Object.assign({}, row, { details_error: result.reason }) as Row);
    await sleep(PACING_MS);
  }

  // Only what the direct fetch could not read goes to Apify, and only so many.
  for (const [index, row] of failedDirect.entries()) {
    const directReason = (row as Row & { details_error?: string }).details_error ?? "direct fetch failed";
    // A re-read for the listing-day table is not worth a paid fetch: the stored page stays, and peers tables fill in.
    if (readBeforeListing(row)) {
      await recordFailure(row, `${directReason}; listing re-read, no Apify`);
      continue;
    }
    if (!apifyToken || index >= APIFY_MAX_PER_RUN || Date.now() - started > RUN_BUDGET_MS) {
      await recordFailure(row, `${directReason}${apifyToken ? "; Apify fallback deferred to a later run" : "; no APIFY_API_KEY"}`);
      continue;
    }
    const result = parseDetail(await fetchViaApify(row.detail_url!, apifyToken), "via Apify: ");
    if ("detail" in result) {
      viaApify++;
      await store(row, result, "chittorgarh via apify");
    } else {
      await recordFailure(row, `${directReason}; ${result.reason}`);
    }
  }

  const listing = await refreshListingFigures(supabase, today);

  // Nothing readable at all from a non-empty batch is an outage; a few pages
  // failing is not, and is reported per slug.
  const status = (due.length > 0 && fetched === 0) || writeErrors > 0 ? 500 : 200;
  return json({ ok: status === 200, due: due.length, fetched, viaApify, subscriptions, news: newsStored, failed: failures, listing }, status);
});

type ListedPage = { id: string; name: string; listing_date: string | null; price_band_max: number | null; details: { sections?: DetailSection[] } | null; details_fetched_at: string | null; listing_figures: unknown };

/**
 * Listing-day figures for every issue listed in the last year, from its own page or from the
 * "Recently Listed" tables on later pages (see _shared/ipo-listing-day.ts). Only changed rows
 * are written. Returns the count written, or the error; it never fails the call.
 */
async function refreshListingFigures(supabase: ReturnType<typeof createClient>, today: string): Promise<number | string> {
  try {
    const since = new Date(Date.now() - LISTING_FIGURES_DAYS * 86_400_000).toISOString().slice(0, 10);
    const pages = await allPages<ListedPage>((a, b) =>
      supabase.from("ipos").select("id,name,listing_date,price_band_max,details,details_fetched_at,listing_figures")
        .gte("listing_date", since).order("listing_date").order("id").range(a, b), 200);
    const peers = peerListings(pages.flatMap((p) =>
      p.details?.sections && p.details_fetched_at ? [{ sections: p.details.sections, read_on: istDate(new Date(p.details_fetched_at)) }] : []));
    let written = 0;
    for (const page of pages) {
      if (!page.listing_date || page.listing_date > today) continue;
      const figures = listingFigures({ name: page.name, sections: page.details?.sections ?? null, issue_price: page.price_band_max }, peers);
      if (!figures || JSON.stringify(figures) === JSON.stringify(page.listing_figures)) continue;
      const { error } = await supabase.from("ipos").update({ listing_figures: figures }).eq("id", page.id);
      if (error) return `write: ${error.message}`;
      written++;
    }
    return written;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
