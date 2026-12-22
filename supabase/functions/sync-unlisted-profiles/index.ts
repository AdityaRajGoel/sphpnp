// Company profiles for the unlisted company pages: description, strengths and risks, board,
// shareholding, reported valuation and statements, read from two public company directories
// (parser: _shared/unlisted-profile.ts). Company information only: neither is named on the
// site, and their prices and lot sizes are never read.
//
// A few pages per call, the stalest first, spaced out; the VPS runner calls it in a loop
// (jobs/sync.sh loop) until a call reports `wrapped`, meaning every page has been tried
// within REFRESH_HOURS.
import { createClient } from "npm:@supabase/supabase-js@2";
import { requirePrivateSources } from "../_shared/private-sources.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";
import { parseProfileA, parseProfileB, type ParsedProfile } from "../_shared/unlisted-profile.ts";

const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const BATCH = 12;
const SPACING_MS = 1500;
const FETCH_TIMEOUT_MS = 20_000;
const REFRESH_HOURS = 144;
const MAX_SITEMAP_URLS = 600;

interface Source {
  code: "a" | "b";
  sitemap: string;
  /** A page URL this source's parser can read. */
  accepts: (url: URL) => boolean;
  parse: (html: string) => ParsedProfile | null;
}

/** Source A pages are /<CODE>/<slug>; paths robots.txt disallows (and the RSC query form) are skipped. */
const SOURCES: Source[] = [
  {
    code: "a",
    sitemap: "https://www.incredunlisted.com/sitemap.xml",
    accepts: (u) => u.hostname === "www.incredunlisted.com" && /^\/[A-Za-z0-9]+\/[a-z0-9-]+\/?$/.test(u.pathname) && !u.search,
    parse: parseProfileA,
  },
  {
    code: "b",
    sitemap: "https://www.unlistedbazar.in/sitemap.xml",
    accepts: (u) => u.hostname === "www.unlistedbazar.in" && u.pathname.includes("/stock/") && !u.search,
    parse: parseProfileB,
  },
];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

/** Page URLs from a sitemap; one that cannot be read costs only that source this call. */
async function sitemapUrls(source: Source): Promise<string[]> {
  try {
    const xml = await getText(source.sitemap);
    const urls: string[] = [];
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      try {
        const u = new URL(m[1].replace(/&amp;/g, "&"));
        if (source.accepts(u)) urls.push(u.toString());
      } catch { /* a malformed entry is skipped */ }
    }
    return urls.slice(0, MAX_SITEMAP_URLS);
  } catch (err) {
    console.error(`sitemap ${source.code} failed: ${err instanceof Error ? err.message : String(err)}`);
    return [];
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

  const [lists, known] = await Promise.all([
    Promise.all(SOURCES.map(async (s) => ({ source: s, urls: await sitemapUrls(s) }))),
    supabase.from("unlisted_profiles").select("page_url,attempted_at").limit(2000),
  ]);
  if (known.error) return json({ error: `profiles read failed: ${known.error.message}` }, 500);

  const attempted = new Map((known.data ?? []).map((r) => [r.page_url as string, Date.parse(r.attempted_at as string)]));
  const cutoff = Date.now() - REFRESH_HOURS * 3_600_000;
  const due = lists
    .flatMap(({ source, urls }) => urls.map((url) => ({ source, url, last: attempted.get(url) ?? 0 })))
    .filter((p) => p.last < cutoff)
    .sort((a, b) => a.last - b.last);
  const batch = due.slice(0, BATCH);

  const failures: Array<{ page: string; message: string }> = [];
  let saved = 0;
  for (const { source, url } of batch) {
    // Marked first, so a page that keeps failing moves to the back of the queue.
    const now = new Date().toISOString();
    if (attempted.has(url)) await supabase.from("unlisted_profiles").update({ attempted_at: now }).eq("page_url", url);
    else await supabase.from("unlisted_profiles").upsert({ page_url: url, source: source.code, name_key: "", attempted_at: now }, { onConflict: "page_url" });
    const label = `${source.code}:${new URL(url).pathname}`;
    try {
      const parsed = source.parse(await getText(url));
      const nameKey = parsed ? companyKey(parsed.name) : "";
      // A page that parsed to nothing is a markup change, not a company with no data.
      if (!parsed || !nameKey) {
        failures.push({ page: label, message: "parsed nothing (markup likely changed)" });
      } else {
        const { error } = await supabase.from("unlisted_profiles").upsert({
          page_url: url, source: source.code, isin: parsed.isin, name_key: nameKey, profile: parsed.profile,
          attempted_at: new Date().toISOString(), fetched_at: new Date().toISOString(),
        }, { onConflict: "page_url" });
        if (error) failures.push({ page: label, message: `upsert: ${error.message}` });
        else saved++;
      }
    } catch (err) {
      failures.push({ page: label, message: err instanceof Error ? err.message : String(err) });
    }
    await sleep(SPACING_MS);
  }

  const remaining = due.length - batch.length;
  const body = { saved, failed: failures.length, remaining, wrapped: remaining === 0, failures: failures.slice(0, 5) };
  // Every page in a non-empty batch failing is what a blocked or changed site looks like: fail loudly.
  return json(body, batch.length > 0 && saved === 0 ? 502 : 200);
});
