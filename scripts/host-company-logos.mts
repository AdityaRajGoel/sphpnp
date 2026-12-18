// Nightly company logos (jobs/host-company-logos.sh -> /var/www/sphpnp-data/logos, served at
// /logos/<SYMBOL>.webp). For each stock with a website in company_profiles (BSE), reads the
// homepage, tries its icons best first (scripts/lib/company-logos.mjs), and keeps the first
// that is at least MIN_PX square, re-encoded with sharp to a 128px WebP. Re-encoding means
// we serve only pixels we made: no SVG scripts, no odd formats, one size everywhere.
//
// A logo is refreshed after 30 days and a miss retried after 7, so after the first week the
// nightly run is small. Each company is one homepage and a few icon requests, one at a time.
//
// Safety: the website comes from BSE's filing, not from us, so every request (and every
// redirect hop) must resolve to a public address; responses are size-capped and time-limited.
// Then IPOs: a listed IPO shares its stock's logo; any other IPO with a company website in
// its issue page's contact details (scripts/lib/company-logos.mjs ipoWebsite) gets its own,
// saved as ipo-<slug>.webp. logos/ipo.json maps each IPO slug to the file name it uses.

import { lookup } from "node:dns/promises";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  alternateHost, faviconServiceUrl, iconCandidates, ipoLogoName, ipoWebsite, isDue, isPrivateAddress, largestBitmapInIco, largestPngInIco, matchIposToSymbols, parseWikidataWebsites, safeSymbol, wikidataWebsiteQuery,
} from "./lib/company-logos.mjs";

const REST_URL = process.env.REST_URL ?? "http://127.0.0.1:8000/rest/v1";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const OUT_DIR = process.env.LOGO_DIR ?? "/var/www/sphpnp-data/logos";
const STATE_FILE = process.env.LOGO_STATE ?? "/var/www/sphpnp-data/logos-state.json";
const MAX_COMPANIES = Number(process.env.MAX_COMPANIES ?? 300);
const PACE_MS = 800;
const PAGE_ROWS = 1000; // PostgREST caps a read at 1,000 rows
const MAX_HTML_BYTES = 1_500_000;
const MAX_IMAGE_BYTES = 1_000_000;
const MAX_REDIRECTS = 4;
const MAX_ICON_TRIES = 4;
const MIN_PX = 64;
const OUT_PX = 128;
const TIMEOUT_MS = 12_000;
// A common desktop browser: many corporate sites refuse unknown clients outright.
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

type StateEntry = { at: string; ok: boolean; src?: string; error?: string };
type State = Record<string, StateEntry>;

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

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("not http(s)");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("non-standard port");
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("private address");
}

async function readCapped(res: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Error("too large");
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** GET with every redirect hop checked against private addresses. Returns the body and final URL. */
async function safeGet(start: string, maxBytes: number, accept: string): Promise<{ body: Buffer; url: string; type: string }> {
  let url = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, Accept: accept },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      await res.body?.cancel();
      if (!next) throw new Error(`redirect ${res.status} without location`);
      url = new URL(next, url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`HTTP ${res.status}`);
    }
    return { body: await readCapped(res, maxBytes), url: url.href, type: res.headers.get("content-type") ?? "" };
  }
  throw new Error("too many redirects");
}

/** A 128px square WebP from an icon, or null if it is not an image we can use. */
async function toLogo(raw: Buffer, type: string): Promise<Buffer | null> {
  const isIco = /icon/i.test(type) || (raw.length > 4 && raw.readUInt16LE(0) === 0 && raw.readUInt16LE(2) === 1);
  const png = isIco ? largestPngInIco(raw) : raw;
  const bitmap = isIco && !png ? largestBitmapInIco(raw) : null;
  if (!png && !bitmap) return null;
  const image = bitmap
    ? sharp(bitmap.data, { raw: { width: bitmap.width, height: bitmap.height, channels: 4 } })
    : sharp(png as Buffer, { density: 300, limitInputPixels: 25_000_000, failOn: "error" });
  const meta = await image.metadata();
  const isVector = meta.format === "svg";
  if (!isVector && Math.min(meta.width ?? 0, meta.height ?? 0) < MIN_PX) return null;
  return image
    .resize(OUT_PX, OUT_PX, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 88, effort: 5 })
    .toBuffer();
}

/** The homepage; on a certificate, DNS or connection failure, the same site with "www." toggled. */
async function getHomepage(website: string): Promise<{ body: Buffer; url: string; type: string }> {
  try {
    return await safeGet(website, MAX_HTML_BYTES, "text/html,application/xhtml+xml");
  } catch (e) {
    const other = alternateHost(website);
    if (!other || /^HTTP \d/.test((e as Error).message)) throw e;
    return safeGet(other, MAX_HTML_BYTES, "text/html,application/xhtml+xml");
  }
}

/** The site's own icon first; if the site refuses us or has none big enough, the favicon service's. */
async function fetchLogo(website: string): Promise<{ logo: Buffer; src: string }> {
  try {
    return await fetchSiteLogo(website);
  } catch (e) {
    const src = faviconServiceUrl(website);
    try {
      const icon = await safeGet(src, MAX_IMAGE_BYTES, "image/*");
      const logo = await toLogo(icon.body, icon.type);
      if (logo) return { logo, src };
    } catch {
      /* the service has nothing either: report the site's own failure */
    }
    throw e;
  }
}

async function fetchSiteLogo(website: string): Promise<{ logo: Buffer; src: string }> {
  const page = await getHomepage(website);
  const candidates = iconCandidates(page.body.toString("utf8"), page.url).slice(0, MAX_ICON_TRIES);
  for (const candidate of candidates) {
    try {
      const icon = await safeGet(candidate, MAX_IMAGE_BYTES, "image/*");
      const logo = await toLogo(icon.body, icon.type);
      if (logo) return { logo, src: candidate };
    } catch {
      /* this icon failed; try the next */
    }
    await sleep(PACE_MS / 2);
  }
  throw new Error("no usable icon");
}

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

await mkdir(OUT_DIR, { recursive: true });
const state = await readState();
const profiles = await restAll<{ symbol: string; website_url: string | null }>(
  "company_profiles", "select=symbol,website_url&website_url=not.is.null&order=symbol",
);
// Stocks BSE's filings give no website for (TCS, Reliance and SBI among them): Wikidata's
// official website by ISIN, asked only for those due, a batch at a time.
const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const WIKIDATA_BATCH = 150;
const WIKIDATA_UA = "sphpnp-logo-sync/1.0 (https://www.sphpnp.com)";
async function wikidataWebsites(isins: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let i = 0; i < isins.length; i += WIKIDATA_BATCH) {
    const query = wikidataWebsiteQuery(isins.slice(i, i + WIKIDATA_BATCH));
    try {
      const res = await fetch(`${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(query)}`, {
        headers: { "User-Agent": WIKIDATA_UA, Accept: "application/sparql-results+json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (const [isin, site] of parseWikidataWebsites(await res.json())) found.set(isin, site);
    } catch (e) {
      console.log(`wikidata websites batch ${i / WIKIDATA_BATCH + 1} failed: ${(e as Error).message}`);
    }
    await sleep(PACE_MS * 2);
  }
  return found;
}
const withSite = new Set(profiles.map((p) => p.symbol));
const listed = await restAll<{ symbol: string; isin: string | null }>("nse_securities", "select=symbol,isin&isin=not.is.null&order=symbol");
const noSite = listed.filter((s) => s.isin && safeSymbol(s.symbol) && !withSite.has(s.symbol) && isDue(state[s.symbol]));
const sites = await wikidataWebsites(noSite.map((s) => s.isin as string));
const fromWikidata = noSite.flatMap((s) => (sites.has(s.isin as string) ? [{ symbol: s.symbol, website_url: sites.get(s.isin as string) as string }] : []));
console.log(`no website on file ${noSite.length}, found on Wikidata ${fromWikidata.length}`);
const due = [...profiles, ...fromWikidata].filter((p) => safeSymbol(p.symbol) && p.website_url && isDue(state[p.symbol])).slice(0, MAX_COMPANIES);

let saved = 0, missed = 0;
for (const { symbol, website_url } of due) {
  const at = new Date().toISOString();
  try {
    const { logo, src } = await fetchLogo(website_url as string);
    await writeAtomic(path.join(OUT_DIR, `${symbol}.webp`), logo);
    state[symbol] = { at, ok: true, src };
    saved++;
  } catch (e) {
    // A refresh that fails keeps the logo we already have; only the date moves.
    const had = state[symbol]?.ok === true;
    state[symbol] = { at, ok: had, src: had ? state[symbol]?.src : undefined, error: String((e as Error).message).slice(0, 120) };
    missed++;
  }
  await writeAtomic(STATE_FILE, JSON.stringify(state));
  await sleep(PACE_MS);
}

// Listed IPOs reuse their stock's logo: ipo slug -> symbol, for symbols that have a file.
const stockFiles = new Set((await readdir(OUT_DIR)).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)));
const [ipos, securities] = await Promise.all([
  restAll<{ slug: string; name: string }>("ipos", "select=slug,name&status=in.(listed,closed)"),
  restAll<{ symbol: string; name: string }>("nse_securities", "select=symbol,name"),
]);
const listedMap = matchIposToSymbols(ipos, securities, stockFiles) as Record<string, string>;

// Every other IPO with details: its own logo from the company's site, on the same 30/7-day cycle.
type IpoContact = { slug: string; details: { sections?: { title: string; lines?: string[] }[] } | null };
const withDetails = await restAll<IpoContact>("ipos", "select=slug,details&details=not.is.null&order=open_date.desc.nullslast");
const ipoDue = withDetails
  .map(({ slug, details }) => {
    const contact = details?.sections?.find((sec) => /^Contact Details$/i.test(sec.title))?.lines ?? [];
    return { slug, name: ipoLogoName(slug), website: ipoWebsite(contact) };
  })
  .filter((i): i is { slug: string; name: string; website: string } => !listedMap[i.slug] && i.name !== null && i.website !== null && isDue(state[i.name]))
  .slice(0, MAX_COMPANIES);

let ipoSaved = 0;
for (const { name, website } of ipoDue) {
  const at = new Date().toISOString();
  try {
    const { logo, src } = await fetchLogo(website);
    await writeAtomic(path.join(OUT_DIR, `${name}.webp`), logo);
    state[name] = { at, ok: true, src };
    ipoSaved++;
  } catch (e) {
    const had = state[name]?.ok === true;
    state[name] = { at, ok: had, src: had ? state[name]?.src : undefined, error: String((e as Error).message).slice(0, 120) };
  }
  await writeAtomic(STATE_FILE, JSON.stringify(state));
  await sleep(PACE_MS);
}

const files = new Set((await readdir(OUT_DIR)).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)));
const ownMap = Object.fromEntries(
  withDetails.map(({ slug }) => [slug, ipoLogoName(slug)] as const).filter((e): e is [string, string] => e[1] !== null && files.has(e[1])),
);
// A listing's stock logo wins over the logo saved while it was an IPO.
const ipoMap = { ...ownMap, ...listedMap };
await writeAtomic(path.join(OUT_DIR, "ipo.json"), JSON.stringify(ipoMap));

console.log(`profiles ${profiles.length}, due ${due.length}, saved ${saved}, missed ${missed}, logos on disk ${files.size}, ipo logos saved ${ipoSaved} of ${ipoDue.length} due, ipos mapped ${Object.keys(ipoMap).length}`);
