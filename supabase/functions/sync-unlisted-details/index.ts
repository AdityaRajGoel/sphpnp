// Company details for the unlisted company pages (/unlisted-space/:slug): description,
// ISIN, share count, price history, annual financials, shareholding and recent news, read from each
// company's page on the firm's own unlisted dealing service (parser: _shared/unlisted-company.ts).
//
// A few companies per call, the stalest first, spaced out; the VPS runner calls it in a
// loop (jobs/sync.sh loop) until a call reports `wrapped`, meaning every company has been
// refreshed within REFRESH_HOURS.
import { createClient } from "npm:@supabase/supabase-js@2";
import { namesPrivateSource, requirePrivateSources, type PrivateSources } from "../_shared/private-sources.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";
import { parseCompanyPage } from "../_shared/unlisted-company.ts";
import { parseGoogleNewsRss, unlistedNewsQuery, type NewsItem } from "../_shared/google-news.ts";
import { findListed, type ListedSecurity } from "../_shared/unlisted-listed.ts";
import { allPages } from "../_shared/paging.ts";

const USER_AGENT = "Mozilla/5.0 (compatible; sphpnp-price-monitor/1.0; +https://www.sphpnp.com)";
/** Companies fetched per call: about 15 pages keeps a call well inside the runner's timeout. */
const BATCH = 15;
/** Pause between page fetches, so the service sees a slow reader, not a burst. */
const SPACING_MS = 1500;
const FETCH_TIMEOUT_MS = 20_000;
/** A company refreshed more recently than this is skipped; the pass is done when none are older. */
const REFRESH_HOURS = 20;
/** Headlines kept per company. */
const NEWS_LIMIT = 6;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getPage(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

/** Headlines naming the company; a failure costs only the news, never the company's details. */
async function fetchNews(name: string): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(unlistedNewsQuery(name))}&hl=en-IN&gl=IN&ceid=IN:en`;
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return res.ok ? parseGoogleNewsRss(await res.text(), name.replace(/^the\s+/i, ""), NEWS_LIMIT) : [];
  } catch {
    return [];
  }
}

/**
 * Record which companies already trade on NSE (the site then shows "Already listed" and links
 * to the stock page instead of a price). Every call rewrites the whole set: a match that no
 * longer holds is removed. Returns the count, or an error message; it never fails the call.
 */
async function markListed(
  supabase: ReturnType<typeof createClient>,
  names: string[],
  details: Array<{ match_key: unknown; isin: unknown }>,
): Promise<number | string> {
  try {
    const nse = await allPages<ListedSecurity>((a, b) => supabase.from("nse_securities").select("symbol,name,isin").order("symbol").range(a, b));
    if (nse.length < 1000) return `nse_securities has only ${nse.length} rows; skipped`;
    // The site's own stock list adds companies listed only on BSE (NSE itself, since 24 Sep 2026),
    // which NSE's securities list can never hold. Their stock pages exist under the same symbol.
    const site = await allPages<{ symbol: string; name: string | null }>((a, b) => supabase.from("screener_stocks").select("symbol,name").order("symbol").range(a, b));
    const onNse = new Set(nse.map((s) => s.symbol));
    const securities: ListedSecurity[] = [
      ...nse,
      ...site.filter((s) => s.name && !onNse.has(s.symbol)).map((s) => ({ symbol: s.symbol, name: String(s.name), isin: null })),
    ];
    const isins = new Map(details.map((d) => [String(d.match_key), typeof d.isin === "string" ? d.isin : null]));
    const keys = [...new Set(names.map(companyKey).filter(Boolean))];
    const matches = findListed(keys.map((key) => ({ key, isin: isins.get(key) ?? null })), securities);
    const now = new Date().toISOString();
    if (matches.length) {
      const { error } = await supabase.from("unlisted_listed_matches").upsert(matches.map((m) => ({ ...m, checked_at: now })), { onConflict: "match_key" });
      if (error) return `upsert: ${error.message}`;
    }
    const { error } = await supabase.from("unlisted_listed_matches").delete().lt("checked_at", now);
    return error ? `cleanup: ${error.message}` : matches.length;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // Writes with the service-role key: a missing SYNC_SECRET locks the endpoint rather than opening it.
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  let sources: PrivateSources;
  try {
    sources = requirePrivateSources();
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const [quotes, details] = await Promise.all([
    supabase.from("unlisted_market_quotes").select("company_name,quote_url").not("quote_url", "is", null).limit(1000),
    supabase.from("unlisted_company_details").select("match_key,attempted_at,isin").limit(1000),
  ]);
  if (quotes.error) return json({ error: `quotes read failed: ${quotes.error.message}` }, 500);
  if (details.error) return json({ error: `details read failed: ${details.error.message}` }, 500);

  // Only source A's company pages carry the structured data the parser reads.
  const detailOrigin = new URL(sources.a.listUrl).origin;
  const refreshed = new Map((details.data ?? []).map((d) => [d.match_key as string, Date.parse(d.attempted_at as string)]));
  const cutoff = Date.now() - REFRESH_HOURS * 3_600_000;
  const due = new Map<string, { name: string; url: string; last: number }>();
  for (const q of quotes.data ?? []) {
    const url = String(q.quote_url ?? "");
    if (!url.startsWith(`${detailOrigin}/`)) continue;
    const key = companyKey(String(q.company_name));
    const last = refreshed.get(key) ?? 0;
    if (key && last < cutoff && !due.has(key)) due.set(key, { name: String(q.company_name), url, last });
  }
  const batch = [...due].sort((a, b) => a[1].last - b[1].last).slice(0, BATCH);

  const failures: Array<{ company: string; message: string }> = [];
  let saved = 0;
  for (const [key, company] of batch) {
    // Marked first, so a company whose page keeps failing moves to the back of the queue.
    await supabase.from("unlisted_company_details").upsert({ match_key: key, company_name: company.name, attempted_at: new Date().toISOString() }, { onConflict: "match_key" });
    try {
      const d = parseCompanyPage(await getPage(company.url));
      // A page that parsed to nothing is a markup change, not a company with no data.
      if (d.price_series.length === 0 && d.financials.length === 0 && d.about.length === 0) {
        failures.push({ company: company.name, message: "parsed nothing (markup likely changed)" });
      } else {
        const news = (await fetchNews(company.name)).filter((n) => !namesPrivateSource(`${n.title} ${n.source}`));
        const { error } = await supabase.from("unlisted_company_details").upsert({
          match_key: key, company_name: company.name, ...d, news, fetched_at: new Date().toISOString(),
        }, { onConflict: "match_key" });
        if (error) failures.push({ company: company.name, message: `upsert: ${error.message}` });
        else saved++;
      }
    } catch (err) {
      failures.push({ company: company.name, message: err instanceof Error ? err.message : String(err) });
    }
    await sleep(SPACING_MS);
  }

  const listed = await markListed(supabase, (quotes.data ?? []).map((q) => String(q.company_name)), details.data ?? []);

  const remaining = due.size - batch.length;
  const body = { saved, failed: failures.length, remaining, wrapped: remaining === 0, listed, failures: failures.slice(0, 5) };
  // Every page in a non-empty batch failing is what a blocked or changed site looks like: fail loudly.
  return json(body, batch.length > 0 && saved === 0 ? 502 : 200);
});
