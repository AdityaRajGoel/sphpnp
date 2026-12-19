// Company logos: fetch, check, then save - one company at a time.
//
// For every listed stock (most-viewed first), every IPO and every unlisted company, find the
// company's website (BSE filing, then Wikidata by ISIN, then its screener.in page), skip it if
// the domain is parked, gather logo candidates (the site's JSON-LD logo, its header logo, its
// app-manifest and touch icons, its declared icons, and last Google's favicon service), and
// measure each one (scripts/lib/logo-quality.mjs) before anything is written. The best-scoring
// usable candidate is trimmed to its content, fitted into a 128px tile (white marks on a dark
// tile) and saved as <key>.webp; a doubtful one goes to REVIEW_DIR instead of being published.
//
// Keys: <SYMBOL> for stocks, ipo-<slug> for IPOs, unlisted-<slug> for unlisted companies.
// logos/ipo.json maps each IPO slug to the file it uses (a listed IPO uses its stock's logo).
//
// Runs nightly on the VPS (jobs/host-company-logos.sh) and can run on a Mac into a staging
// folder (LOGO_DIR, REVIEW_DIR, LOGO_STATE, REST_URL, SUPABASE_ANON_KEY) for review before upload.
// Safety: every request and redirect hop must resolve to a public address; sizes and times
// are capped; nothing from a page is ever served except pixels we re-encode.

import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  faviconServiceUrl, iconCandidates, ipoLogoName, ipoWebsite, isDue, matchIposToSymbols, parseWikidataWebsites, safeSymbol, wikidataWebsiteQuery,
} from "./lib/company-logos.mjs";
import { MAX_HTML_BYTES, MAX_IMAGE_BYTES, getHomepage, judgeImage, safeGet } from "./lib/logo-image.mts";
import { unlistedSlug } from "./lib/unlisted-routes.mjs";
import { rankProfileRows } from "../supabase/functions/_shared/unlisted-profile.ts";
import { headerLogoCandidates, isParkedDomain, isRefusedSource, jsonLdLogos, manifestHref, manifestIcons, nameTokens, screenerWebsite } from "./lib/logo-quality.mjs";

const REST_URL = process.env.REST_URL ?? "http://127.0.0.1:8000/rest/v1";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const OUT_DIR = process.env.LOGO_DIR ?? "/var/www/sphpnp-data/logos";
const REVIEW_DIR = process.env.REVIEW_DIR ?? "/var/www/sphpnp-data/logos-review";
const STATE_FILE = process.env.LOGO_STATE ?? "/var/www/sphpnp-data/logos-state.json";
const MAX_COMPANIES = Number(process.env.MAX_COMPANIES ?? 400);
/** Companies worked on at once; each one's requests are strictly one after another. */
const WORKERS = Math.max(1, Math.min(4, Number(process.env.WORKERS ?? 3)));
const PAGE_ROWS = 1000; // PostgREST caps a read at 1,000 rows
const MAX_CANDIDATES = 7;
const STEP_MS = 400;
/** screener.in is asked at most once per this many ms, whatever the worker count. */
const SCREENER_GAP_MS = 2_000;
const WIKIDATA_UA = "sphpnp-logo-sync/1.0 (https://www.sphpnp.com)";

/** How much each kind of candidate is trusted, added to its measured quality score. */
const SOURCE_WEIGHT: Record<string, number> = { jsonld: 20, header: 15, manifest: 12, icon: 8, favicon: 0 };

/** `rejected`: image addresses a person refused on review; never taken again for that company. */
type StateEntry = { at: string; ok: boolean; src?: string; kind?: string; score?: number; website?: string; review?: boolean; dark?: boolean; error?: string; rejected?: string[]; reviewed?: boolean };
type State = Record<string, StateEntry>;
/** `websites`: every address known for the company, best first; each is tried until one answers. */
type Entity = { key: string; name: string; websites: string[]; isin: string | null; priority: number; symbol?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

if (!ANON_KEY) {
  console.log("SUPABASE_ANON_KEY is not set");
  process.exit(1);
}

async function restAll<T>(table: string, query: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const res = await fetch(`${REST_URL}/${table}?${query}`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, Range: `${from}-${from + PAGE_ROWS - 1}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
    const page = (await res.json()) as T[];
    rows.push(...page);
    if (page.length < PAGE_ROWS) return rows;
  }
}

// ---------- finding a logo for one company ----------

let lastScreener = 0;
/** The company's website from its screener.in page; screener.in is asked politely, one page at a time. */
async function screenerSite(symbol: string): Promise<string | null> {
  const slot = Math.max(Date.now(), lastScreener + SCREENER_GAP_MS);
  lastScreener = slot;
  await sleep(slot - Date.now());
  try {
    const page = await safeGet(`https://www.screener.in/company/${encodeURIComponent(symbol)}/`, MAX_HTML_BYTES, "text/html");
    return screenerWebsite(page.body.toString("utf8"));
  } catch {
    return null;
  }
}

type Candidate = { url: string; kind: string };

async function candidatesFor(e: Entity, html: string, pageUrl: string): Promise<Candidate[]> {
  const tokens = nameTokens(e.name, pageUrl);
  const list: Candidate[] = [
    ...jsonLdLogos(html, pageUrl).map((url: string) => ({ url, kind: "jsonld" })),
    ...headerLogoCandidates(html, pageUrl, tokens).map((url: string) => ({ url, kind: "header" })),
  ];
  const manifest = manifestHref(html, pageUrl);
  if (manifest) {
    try {
      const m = await safeGet(manifest, 200_000, "application/manifest+json,application/json");
      list.push(...manifestIcons(JSON.parse(m.body.toString("utf8")), m.url).map((url: string) => ({ url, kind: "manifest" })));
    } catch {
      /* no usable manifest: the other candidates stand */
    }
  }
  list.push(...iconCandidates(html, pageUrl).map((url: string) => ({ url, kind: "icon" })));
  const seen = new Set<string>();
  return list.filter((c) => !seen.has(c.url) && seen.add(c.url)).slice(0, MAX_CANDIDATES);
}

type Best = { logo: Buffer; src: string; kind: string; score: number; review: boolean; dark: boolean };

async function tryCandidate(c: Candidate): Promise<Best | { reason: string }> {
  try {
    const img = await safeGet(c.url, MAX_IMAGE_BYTES, "image/*");
    const j = await judgeImage(img.body, img.type);
    if ("reason" in j) return j;
    return { ...j, src: c.url, kind: c.kind, score: j.score + (SOURCE_WEIGHT[c.kind] ?? 0) };
  } catch (err) {
    return { reason: (err as Error).message.slice(0, 60) };
  }
}

/** Better = not marked for review, then the higher score. */
const better = (a: Best, b: Best | null) => !b || (b.review && !a.review) || (a.review === b.review && a.score > b.score);

async function findLogo(e: Entity): Promise<{ best: Best | null; website: string | null; error?: string }> {
  // Every known address in turn (BSE filing, Wikidata), then screener.in's, until one answers.
  const sites = [...e.websites];
  let page: { body: Buffer; url: string } | null = null;
  let website: string | null = null;
  let homepageError = "";
  for (let i = 0; i <= sites.length && !page; i++) {
    if (i === sites.length) {
      if (!e.symbol || i > 2) break;
      const extra = await screenerSite(e.symbol);
      if (!extra || sites.includes(extra)) break;
      sites.push(extra);
    }
    website = website ?? sites[i];
    try {
      page = await getHomepage(sites[i]);
      website = sites[i];
    } catch (err) {
      homepageError = `homepage: ${(err as Error).message.slice(0, 60)}`;
    }
  }
  if (!website) return { best: null, website: null, error: "no website" };
  const html = page?.body.toString("utf8") ?? "";
  if (page && isParkedDomain(html)) return { best: null, website, error: "parked domain" };
  // A homepage that refuses us (bot shields, a dead domain) still often serves its icons.
  const pageUrl = page?.url ?? website;
  const candidates = page ? await candidatesFor(e, html, page.url) : [
    { url: new URL("/apple-touch-icon.png", website).href, kind: "icon" },
    { url: new URL("/favicon.ico", website).href, kind: "icon" },
  ];
  let best: Best | null = null;
  const reasons: string[] = homepageError ? [homepageError] : [];
  const refused = state[e.key];
  for (const c of candidates) {
    if (isRefusedSource(c.url, refused)) {
      reasons.push(`${c.kind}:refused on review`);
      continue;
    }
    await sleep(STEP_MS);
    const r = await tryCandidate(c);
    if ("reason" in r) {
      reasons.push(`${c.kind}:${r.reason}`);
      continue;
    }
    if (better(r, best)) best = r;
    if (best && best.kind === "jsonld" && !best.review && best.score >= 100) break; // nothing beats a clean declared logo
  }
  if (!best || best.review) {
    // Last resort: the favicon service, only when it has a real 128px icon.
    await sleep(STEP_MS);
    const favicon = faviconServiceUrl(pageUrl);
    const r = isRefusedSource(favicon, refused) ? { reason: "refused on review" } : await tryCandidate({ url: favicon, kind: "favicon" });
    if (!("reason" in r) && better(r, best)) best = r;
  }
  return { best, website, error: best ? undefined : `no usable logo (${reasons.slice(0, 3).join("; ") || "no candidates"})` };
}

// ---------- the run ----------

async function writeAtomic(file: string, data: Buffer | string): Promise<void> {
  const tmp = `${file}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

async function readState(): Promise<State> {
  try {
    const parsed: unknown = JSON.parse(await readFile(STATE_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as State) : {};
  } catch {
    return {};
  }
}

async function wikidataWebsites(isins: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let i = 0; i < isins.length; i += 150) {
    try {
      const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(wikidataWebsiteQuery(isins.slice(i, i + 150)))}`, {
        headers: { "User-Agent": WIKIDATA_UA, Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) for (const [isin, site] of parseWikidataWebsites(await res.json())) found.set(isin, site);
    } catch {
      /* one batch failing costs only its websites */
    }
    await sleep(1_500);
  }
  return found;
}

/** ONLY=KEY1,KEY2 runs just those companies, for trying the checks on known cases. */
const ONLY = new Set((process.env.ONLY ?? "").split(",").map((k) => k.trim()).filter(Boolean));

await mkdir(OUT_DIR, { recursive: true });
await mkdir(REVIEW_DIR, { recursive: true });
const state = await readState();

const [profiles, securities, screener, ipos, unlisted] = await Promise.all([
  restAll<{ symbol: string; website_url: string | null }>("company_profiles", "select=symbol,website_url&website_url=not.is.null&order=symbol"),
  restAll<{ symbol: string; name: string; isin: string | null }>("nse_securities", "select=symbol,name,isin&order=symbol"),
  restAll<{ symbol: string }>("screener_stocks", "select=symbol&order=symbol"),
  restAll<{ slug: string; name: string; status: string; details: { sections?: { title: string; lines?: string[] }[] } | null }>("ipos", "select=slug,name,status,details&details=not.is.null&order=open_date.desc.nullslast"),
  restAll<{ name_key: string; isin: string | null; profile: { facts?: { website?: string | null } } | null }>("unlisted_profiles", "select=name_key,isin,profile&fetched_at=not.is.null"),
]);
const quoteNames = await restAll<{ company_name: string }>("unlisted_market_quotes", "select=company_name");
const siteOf = new Map(profiles.map((p) => [p.symbol, p.website_url as string]));
const viewed = new Set(screener.map((s) => s.symbol));

const stocks: Entity[] = securities
  .filter((s) => safeSymbol(s.symbol))
  .map((s) => ({ key: s.symbol, symbol: s.symbol, name: s.name, isin: s.isin, websites: siteOf.has(s.symbol) ? [siteOf.get(s.symbol) as string] : [], priority: viewed.has(s.symbol) ? 0 : 1 }));
// Wikidata's address for every due stock with an ISIN: a second chance when BSE's is dead (SBI's moved to .bank.in).
const needSite = stocks.filter((s) => s.isin && (ONLY.size ? ONLY.has(s.key) : isDue(state[s.key])));
const wiki = await wikidataWebsites(needSite.map((s) => s.isin as string));
for (const s of stocks) {
  const extra = s.isin ? wiki.get(s.isin) : undefined;
  if (extra && !s.websites.some((w) => new URL(w).hostname.replace(/^www\./, "") === new URL(extra).hostname.replace(/^www\./, ""))) s.websites.push(extra);
}

const ipoEntities: Entity[] = ipos.flatMap((i) => {
  const key = ipoLogoName(i.slug);
  const contact = i.details?.sections?.find((s) => /^Contact Details$/i.test(s.title))?.lines ?? [];
  const website = ipoWebsite(contact);
  return key && website ? [{ key, name: i.name, websites: [website], isin: null, priority: 2 }] : [];
});
// Unlisted companies by the site's own slugs (scripts/lib/unlisted-routes.mjs), each matched to
// its stored profiles the way the page does (rankProfileRows), so the file the page asks for -
// unlisted-<slug>.webp - is the one written here.
const withSite = unlisted.filter((u) => u.profile?.facts?.website);
const unlistedEntities: Entity[] = [...new Set(quoteNames.map((q) => unlistedSlug(q.company_name)).filter((s): s is string => !!s && /^[a-z0-9-]{2,80}$/.test(s)))]
  .flatMap((slug) => {
    const website = rankProfileRows(slug, null, withSite).map((u) => u.profile?.facts?.website).find(Boolean);
    return website ? [{ key: `unlisted-${slug}`, name: slug.replace(/-/g, " "), websites: [website], isin: null, priority: 3 }] : [];
  });

const due = [...stocks, ...ipoEntities, ...unlistedEntities]
  .filter((e) => (ONLY.size ? ONLY.has(e.key) : isDue(state[e.key])))
  .sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key))
  .slice(0, MAX_COMPANIES);

console.log(`due ${due.length} (stocks ${due.filter((e) => e.priority < 2).length}, ipos ${due.filter((e) => e.priority === 2).length}, unlisted ${due.filter((e) => e.priority === 3).length}); websites from Wikidata ${wiki.size}`);

let next = 0, saved = 0, reviewed = 0, missed = 0, done = 0;
const started = Date.now();
async function worker(): Promise<void> {
  while (next < due.length) {
    const e = due[next++];
    const at = new Date().toISOString();
    const { best, website, error } = await findLogo(e);
    if (best && !best.review) {
      await writeAtomic(path.join(OUT_DIR, `${e.key}.webp`), best.logo);
      state[e.key] = { at, ok: true, src: best.src, kind: best.kind, score: best.score, website: website ?? undefined, dark: best.dark, rejected: state[e.key]?.rejected };
      saved++;
    } else if (best) {
      await writeAtomic(path.join(REVIEW_DIR, `${e.key}.webp`), best.logo);
      // A logo already published stays until a better one passes; only the date moves.
      state[e.key] = { at, ok: state[e.key]?.ok === true, src: best.src, kind: best.kind, score: best.score, website: website ?? undefined, review: true, rejected: state[e.key]?.rejected };
      reviewed++;
    } else {
      state[e.key] = { at, ok: state[e.key]?.ok === true, src: state[e.key]?.src, website: website ?? undefined, error: error?.slice(0, 120), rejected: state[e.key]?.rejected };
      missed++;
    }
    done++;
    if (done % 25 === 0 || done === due.length) {
      await writeAtomic(STATE_FILE, JSON.stringify(state));
      const mins = ((Date.now() - started) / 60_000).toFixed(1);
      console.log(`progress ${done}/${due.length}: saved ${saved}, review ${reviewed}, missed ${missed}, ${mins} min`);
    }
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await writeAtomic(STATE_FILE, JSON.stringify(state));

// IPO slug -> file: a listed IPO uses its stock's logo when there is one, else its own.
const files = new Set((await readdir(OUT_DIR)).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)));
const listedIpo = matchIposToSymbols(ipos.filter((i) => i.status === "listed" || i.status === "closed"), securities, files) as Record<string, string>;
const ipoMap: Record<string, string> = {};
for (const i of ipos) {
  const own = ipoLogoName(i.slug);
  if (listedIpo[i.slug]) ipoMap[i.slug] = listedIpo[i.slug];
  else if (own && files.has(own)) ipoMap[i.slug] = own;
}
await writeAtomic(path.join(OUT_DIR, "ipo.json"), JSON.stringify(ipoMap));
// Every key with a logo, so the site requests only files that exist (no 404s for the rest).
await writeAtomic(path.join(OUT_DIR, "index.json"), JSON.stringify([...files].sort()));
console.log(`done: saved ${saved}, review ${reviewed}, missed ${missed}; logos on disk ${files.size}; ipos mapped ${Object.keys(ipoMap).length}`);
