// Company facts for the unlisted company pages from open sources: Wikidata (CC0) and the
// company's own homepage (parser: _shared/unlisted-web.ts). Stored as source "w", rank 3, so the
// two directories (sync-unlisted-profiles) win conflicts and this only fills gaps.
//
// A few companies per call, the stalest first, spaced out; the VPS runner calls it in a loop
// (jobs/sync.sh loop) until a call reports `wrapped`, meaning every company has been tried
// within REFRESH_DAYS. A company Wikidata cannot name is stamped too, so it is not retried daily.
import { createClient } from "npm:@supabase/supabase-js@2";
import { allPages } from "../_shared/paging.ts";
import { requirePrivateSources } from "../_shared/private-sources.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";
import { safeWebsite, type Profile } from "../_shared/unlisted-profile.ts";
import {
  buildWebProfile, homepageInfo, isPublicHttpsUrl, pickWikidataEntity, wikidataFacts, wikidataLabelIds, wikidataLabels, wikidataSearchNames,
  wikipediaSummary, wikipediaTitle, type WikipediaSummary,
  type HomepageInfo, type WikidataFacts,
} from "../_shared/unlisted-web.ts";

const USER_AGENT = "Mozilla/5.0 (compatible; sphpnp-research/1.0; +https://www.sphpnp.com)";
const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const BATCH = 8;
/** Wikidata answered "cirrussearch-too-busy" at 1.2 s spacing on the first live run. */
const SPACING_MS = 2000;
const FETCH_TIMEOUT_MS = 15_000;
const REFRESH_DAYS = 30;
const MAX_HTML_CHARS = 600_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Redirects followed by hand, each hop checked, so a company site cannot send the server to an internal address. */
const MAX_REDIRECTS = 3;

async function get(url: string, accept: string): Promise<Response> {
  let target = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpsUrl(target)) throw new Error("refused: not a public https address");
    const res = await fetch(target, { headers: { "User-Agent": USER_AGENT, Accept: accept }, redirect: "manual", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      target = new URL(location, target).toString();
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  }
  throw new Error("too many redirects");
}

/** One Wikidata API call (maxlag=5 asks the server to refuse us when it is busy). */
async function wikidata(params: Record<string, string>): Promise<unknown> {
  const query = new URLSearchParams({ ...params, format: "json", maxlag: "5" });
  const body = await (await get(`${WIKIDATA_API}?${query}`, "application/json")).json();
  if (body?.error) throw new Error(`wikidata: ${body.error.code ?? "error"}`);
  return body;
}

interface Found {
  qid: string;
  facts: WikidataFacts;
  /** The English Wikipedia article the entry links to, if any. */
  article: string | null;
}

/** The company's Wikidata entry with its facts, or null when no entry is the company beyond doubt. */
async function lookupWikidata(name: string): Promise<Found | null> {
  let hit = null;
  for (const search of wikidataSearchNames(name)) {
    hit = pickWikidataEntity(await wikidata({ action: "wbsearchentities", search, language: "en", limit: "7" }), search);
    if (hit) break;
    await sleep(SPACING_MS);
  }
  if (!hit) return null;
  await sleep(SPACING_MS);
  const entity = await wikidata({ action: "wbgetentities", ids: hit.id, props: "claims|descriptions|sitelinks", sitefilter: "enwiki", languages: "en" });
  const ids = wikidataLabelIds(entity);
  let labels: Record<string, string> = {};
  if (ids.length > 0) {
    await sleep(SPACING_MS);
    labels = wikidataLabels(await wikidata({ action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "en" }));
  }
  const facts = wikidataFacts(entity, labels);
  return facts ? { qid: hit.id, facts, article: wikipediaTitle(entity) } : null;
}

/** The lead of the company's Wikipedia article (CC BY-SA, credited on the page); a miss costs only this part. */
async function lookupWikipedia(title: string | null): Promise<WikipediaSummary | null> {
  if (!title) return null;
  try {
    const res = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, "application/json");
    return wikipediaSummary(await res.json(), title);
  } catch (err) {
    console.error(`wikipedia ${title} failed: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/** What the company's own homepage says; a site that will not answer costs only this part. */
async function lookupHomepage(url: string | null): Promise<HomepageInfo | null> {
  if (!url || !isPublicHttpsUrl(url)) return null;
  try {
    const html = (await (await get(url, "text/html")).text()).slice(0, MAX_HTML_CHARS);
    return homepageInfo(html, url);
  } catch (err) {
    console.error(`homepage ${new URL(url).hostname} failed: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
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

  let names: Array<{ company_name: string }>;
  let known: Array<{ page_url: string; name_key: string; attempted_at: string }>;
  try {
    [names, known] = await Promise.all([
      allPages<{ company_name: string }>((from, to) => supabase.from("unlisted_market_quotes").select("company_name").order("company_name").range(from, to)),
      allPages<{ page_url: string; name_key: string; attempted_at: string }>((from, to) =>
        supabase.from("unlisted_profiles").select("page_url,name_key,attempted_at").eq("source", "w").order("page_url").range(from, to)),
    ]);
  } catch (err) {
    return json({ error: `read failed: ${err instanceof Error ? err.message : String(err)}` }, 500);
  }

  // One entry per company, slugged exactly as the company pages are.
  const companies = new Map<string, string>();
  for (const { company_name } of names) {
    const slug = companyKey(company_name);
    if (slug && !companies.has(slug)) companies.set(slug, company_name);
  }
  const attempted = new Map<string, number>();
  for (const r of known) attempted.set(r.name_key, Math.max(attempted.get(r.name_key) ?? 0, Date.parse(r.attempted_at)));
  const cutoff = Date.now() - REFRESH_DAYS * 86_400_000;
  const due = [...companies].map(([slug, name]) => ({ slug, name, last: attempted.get(slug) ?? 0 })).filter((c) => c.last < cutoff).sort((a, b) => a.last - b.last);
  const batch = due.slice(0, BATCH);

  /** Marks a company as tried: its existing row's date, or a bare row when it has none. */
  const stamp = async (slug: string, exists: boolean): Promise<void> => {
    const now = new Date().toISOString();
    if (exists) await supabase.from("unlisted_profiles").update({ attempted_at: now }).eq("source", "w").eq("name_key", slug);
    else await supabase.from("unlisted_profiles").upsert({ page_url: `w:${slug}`, source: "w", name_key: slug, attempted_at: now }, { onConflict: "page_url" });
  };

  const failures: Array<{ company: string; message: string }> = [];
  let saved = 0;
  let unmatched = 0;
  let handled = 0;
  for (const { slug, name } of batch) {
    try {
      const found = await lookupWikidata(name);
      await sleep(SPACING_MS);
      // The website: Wikidata's, else one a directory already stored for this company.
      const stored = await supabase.from("unlisted_profiles").select("profile").eq("name_key", slug).neq("source", "w").limit(5);
      const dirSite = ((stored.data ?? []) as Array<{ profile: Profile | null }>).map((r) => safeWebsite(r.profile?.facts?.website)).find((u) => u !== null) ?? null;
      const site = found?.facts.facts.website ?? dirSite;
      const home = await lookupHomepage(site);
      const article = await lookupWikipedia(found?.article ?? null);
      const profile = buildWebProfile(found?.facts ?? null, home, site, article);
      const now = new Date().toISOString();
      const pageUrl = found ? `https://www.wikidata.org/wiki/${found.qid}` : site ?? `w:${slug}`;
      // The company's one "w" row: older ones (a stamp from before a match) are removed.
      await supabase.from("unlisted_profiles").delete().eq("source", "w").eq("name_key", slug).neq("page_url", pageUrl);
      const row = profile
        ? { page_url: pageUrl, source: "w", isin: profile.facts.isin, name_key: slug, profile, attempted_at: now, fetched_at: now }
        : { page_url: pageUrl, source: "w", name_key: slug, attempted_at: now };
      const { error } = await supabase.from("unlisted_profiles").upsert(row, { onConflict: "page_url" });
      if (error) failures.push({ company: slug, message: `upsert: ${error.message}` });
      else if (profile) saved++;
      else unmatched++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push({ company: slug, message });
      // Stop at once when Wikidata is busy or refusing: the next call resumes with the same company first.
      if (/HTTP (429|503)|maxlag|too-busy/.test(message)) break;
      // Any other failure is stamped, so one company that keeps failing moves to the back of the queue.
      await stamp(slug, attempted.has(slug));
    }
    handled++;
    await sleep(SPACING_MS);
  }

  const remaining = due.length - handled;
  const body = { saved, unmatched, failed: failures.length, remaining, wrapped: remaining === 0, failures: failures.slice(0, 5) };
  // Every company in a non-empty batch failing is what a blocked or changed API looks like: fail loudly.
  return json(body, batch.length > 0 && failures.length === batch.length ? 502 : 200);
});
