// News, orders, deals and filings for every unlisted company page: a Google News search on the
// name newspapers use (_shared/unlisted-seeds.ts), plus BSE filings by listed companies that name
// the company. Sorting and filtering: _shared/unlisted-news.ts.
//
// Four companies an hour, so the whole list is read once a day. Asked faster, Google refuses this
// server: 429 after five companies on 24 Dec 2026, with stock-news reading the same feed. A
// refusal ends the call at once with a 429 and the cursor starts the next one at that company.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cursorAfter, nextBatch } from "../_shared/batch-cursor.ts";
import { allPages } from "../_shared/paging.ts";
import { requirePrivateSources } from "../_shared/private-sources.ts";
import {
  ARCHIVE_YEARS, companyArchiveQuery, companyDealsQuery, companyNewsQuery, companyStories, FEED_NEARLY_FULL, filingStories, selectStories, THIN_COVERAGE,
  type CompanyStory, type ListedFiling,
} from "../_shared/unlisted-news.ts";
import { seedFor, type CompanySeed } from "../_shared/unlisted-seeds.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";

const JOB = "unlisted-news";
const USER_AGENT = "Mozilla/5.0 (compatible; sphpnp-research/1.0; +https://www.sphpnp.com)";
const BATCH = 4;
const SPACING_MS = 8_000;
const FETCH_TIMEOUT_MS = 20_000;
/** The last company starts by then; its two searches fit in the 150 s the schedule allows. */
const RUN_BUDGET_MS = 90_000;
/** Stories saved per company per pass; older ones already stored stay. */
const STORY_LIMIT = 40;
const FILING_LIMIT = 60;
const FILING_DAYS = 400;
const DAY_MS = 86_400_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class RateLimited extends Error {}

async function search(query: string): Promise<string> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  await sleep(SPACING_MS);
  if (res.status === 429 || res.status === 503) {
    await res.body?.cancel();
    throw new RateLimited(`Google News HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
  return await res.text();
}

/** The year's stories; a second search when the first was cut off, or found almost nothing and `archive` allows it. */
async function newsFor(seed: CompanySeed, archive: boolean): Promise<CompanyStory[]> {
  const latest = await search(companyNewsQuery(seed.names));
  const stories = companyStories(latest, seed);
  if ((latest.match(/<item>/g) ?? []).length >= FEED_NEARLY_FULL) {
    return [...stories, ...companyStories(await search(companyDealsQuery(seed.names)), seed)];
  }
  if (archive && stories.length < THIN_COVERAGE) {
    return [...stories, ...companyStories(await search(companyArchiveQuery(seed.names, new Date())), seed)];
  }
  return stories;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  // The filter that keeps the price services' names out of stored text needs these settings.
  try {
    requirePrivateSources();
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const started = Date.now();

  const [quotes, own, cursorRow] = await Promise.all([
    supabase.from("unlisted_market_quotes").select("company_name").limit(1000),
    supabase.from("unlisted_shares").select("name").eq("is_active", true).limit(1000),
    supabase.from("sync_cursors").select("cursor").eq("job", JOB).maybeSingle(),
  ]);
  const readError = quotes.error ?? own.error ?? cursorRow.error;
  if (readError) return json({ error: `read failed: ${readError.message}` }, 500);

  // One entry per company, slugged exactly as the company pages are.
  const companies = new Map<string, string>();
  for (const name of [...(quotes.data ?? []).map((q) => String(q.company_name)), ...(own.data ?? []).map((s) => String(s.name))]) {
    const slug = companyKey(name);
    if (slug && !companies.has(slug)) companies.set(slug, name);
  }
  if (companies.size === 0) return json({ error: "no unlisted companies to search for" }, 500);

  const previous = (cursorRow.data?.cursor as string | null) ?? null;
  const { batch, wrapped } = nextBatch([...companies.keys()].sort(), previous, BATCH);

  let listedNames: Map<string, string>;
  let alreadyStored: Set<string>;
  try {
    const [securities, stored] = await Promise.all([
      allPages<{ symbol: string; name: string | null }>((a, b) => supabase.from("screener_stocks").select("symbol,name").order("symbol").range(a, b)),
      allPages<{ match_key: string }>((a, b) => supabase.from("unlisted_company_news").select("match_key").in("match_key", batch).order("match_key").order("title_key").range(a, b)),
    ]);
    listedNames = new Map(securities.map((s) => [s.symbol, s.name ?? s.symbol]));
    alreadyStored = new Set(stored.map((s) => s.match_key));
  } catch (err) {
    return json({ error: `read failed: ${err instanceof Error ? err.message : String(err)}` }, 500);
  }

  /** Company updates on BSE that mention any of the names. A failure costs only the filings. */
  const filingsFor = async (seed: CompanySeed): Promise<CompanyStory[]> => {
    const since = new Date(Date.now() - FILING_DAYS * DAY_MS).toISOString();
    // Names go inside a PostgREST filter: only letters, digits, spaces, dots and hyphens are let through.
    const terms = seed.names.filter((n) => n.length >= 4 && /^[A-Za-z0-9 .-]+$/.test(n)).slice(0, 3);
    if (terms.length === 0) return [];
    const { data, error } = await supabase.from("bse_announcements").select("symbol,subject,summary,attachment_url,published_at")
      .eq("category", "Company Update").gte("published_at", since)
      .or(terms.flatMap((n) => [`subject.ilike."*${n}*"`, `summary.ilike."*${n}*"`]).join(","))
      .order("published_at", { ascending: false }).limit(FILING_LIMIT);
    if (error) {
      console.error(`filings for ${seed.names[0]} failed: ${error.message}`);
      return [];
    }
    return filingStories((data ?? []) as ListedFiling[], seed.names, (s) => listedNames.get(s) ?? s);
  };

  // The three-year search repeats weekly; a company with nothing stored gets it on its first pass.
  const sunday = new Date().getUTCDay() === 0;
  const failures: Array<{ company: string; message: string }> = [];
  let done = 0;
  let saved = 0;
  let rateLimited = false;
  for (const slug of batch) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const seed = seedFor(slug, companies.get(slug)!);
    try {
      const news = selectStories(await newsFor(seed, sunday || !alreadyStored.has(slug)), STORY_LIMIT);
      const rows = new Map([...news, ...(await filingsFor(seed))].map((s) => [s.title_key, { match_key: slug, ...s, updated_at: new Date().toISOString() }]));
      if (rows.size > 0) {
        const { error } = await supabase.from("unlisted_company_news").upsert([...rows.values()], { onConflict: "match_key,title_key" });
        if (error) throw new Error(`upsert: ${error.message}`);
        saved += rows.size;
      }
    } catch (err) {
      if (err instanceof RateLimited) {
        rateLimited = true;
        break;
      }
      failures.push({ company: slug, message: err instanceof Error ? err.message : String(err) });
    }
    done++;
  }

  const { error: cursorError } = await supabase.from("sync_cursors").upsert(
    { job: JOB, cursor: cursorAfter(previous, batch, done, wrapped), updated_at: new Date().toISOString() }, { onConflict: "job" });
  if (cursorError) return json({ error: `cursor: ${cursorError.message}` }, 500);

  const finished = wrapped && done >= batch.length;
  if (finished) {
    const cutoff = new Date(Date.now() - ARCHIVE_YEARS * 366 * DAY_MS).toISOString();
    const { error } = await supabase.from("unlisted_company_news").delete().lt("published_at", cutoff);
    if (error) failures.push({ company: "(old stories)", message: error.message });
  }
  const body = { companies: done, saved, failed: failures.length, from: batch[0] ?? null, to: batch[done - 1] ?? null, wrapped: finished, rateLimited, failures: failures.slice(0, 5) };
  if (rateLimited) return json(body, 429);
  // Every company in a batch failing is what a blocked or changed feed looks like: fail loudly.
  return json(body, done > 0 && failures.length >= done ? 502 : 200);
});
