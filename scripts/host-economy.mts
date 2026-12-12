// Fetches the economy feeds from the VPS host and hands each to sync-economy, which parses
// and writes it: RBI press releases and notifications, SEBI's RSS, NSE's circulars, and
// RBI's reference-rate archive (the FBIL rates). Same split as host-fetch.mts.
//
// Politeness: eight requests a run, one at a time, spaced out. RBI and NSE want a plain
// browser User-Agent. Backfill the archive once with REF_DAYS=400 (RBI answered a 12-month
// range in one page, measured 2026-12-11); the daily run asks for 14 days.

const SYNC_URL = process.env.SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-economy";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.SYNC_SECRET ?? "";
const REF_DAYS = Number(process.env.REF_DAYS ?? "14");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const TIMEOUT_MS = 30_000;
const GAP_MS = 1_500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(dataset: string, body: string): Promise<string> {
  const res = await fetch(SYNC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON_KEY}`, "x-sync-secret": SYNC_SECRET },
    body: JSON.stringify({ dataset, body }),
    signal: AbortSignal.timeout(120_000),
  });
  return `${res.status} ${(await res.text()).slice(0, 300)}`;
}

// RBI's RSS sits behind several origin servers and one of them kept serving a copy frozen on
// 23 Nov 2026 (Last-Modified of that day) while the others were current; the CDN then caches
// whichever answered. A fresh query string reaches a (possibly) different server, so retry a few
// times, spaced out, and keep the copy with the newest item.
const RSS_TRIES = 4;
const STALE_AFTER_MS = 4 * 86_400_000;
const newestPubDate = (xml: string) => Math.max(0, ...[...xml.matchAll(/<pubDate>([^<]+)</g)].map((m) => Date.parse(`${m[1]} +0530`) || 0));

async function freshestRss(url: string): Promise<{ status: number; text: string }> {
  let best = { status: 0, text: "" };
  for (let i = 0; i < RSS_TRIES; i++) {
    const res = await fetch(i === 0 ? url : `${url}?t=${Date.now()}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = res.ok ? await res.text() : "";
    if (!best.text || newestPubDate(text) > newestPubDate(best.text)) best = { status: res.status, text };
    if (best.text && Date.now() - newestPubDate(best.text) < STALE_AFTER_MS) break;
    await sleep(GAP_MS);
  }
  return best;
}

async function feed(dataset: string, url: string, headers: Record<string, string> = {}) {
  try {
    const rss = dataset.startsWith("rbi-") && url.endsWith(".xml");
    const res = rss ? await freshestRss(url).then((r) => ({ ok: r.text !== "", status: r.status, text: async () => r.text })) : await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) { console.log(`${dataset}: fetch failed (HTTP ${res.status})`); return; }
    console.log(`${dataset}: ${await post(dataset, await res.text())}`);
  } catch (e) {
    console.log(`${dataset}: failed (${e instanceof Error ? e.message : String(e)})`);
  }
}

// FBIL's JSON routes answer plain HTTP with a Referer (no cookies; the site's reCAPTCHA is for its pages).
// Its reference-rate graph runs about a week behind RBI's archive (measured 2026-12-11), so the
// reference rates stay on the archive and FBIL supplies what RBI does not: the T-bill curve and MIBOR.
const FBIL = "https://www.fbil.org.in/wasdm";
const fbil = (dataset: string, path: string) => feed(dataset, `${FBIL}/${path}`, { Referer: "https://www.fbil.org.in/", Accept: "application/json" });

const ddmmyyyy = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

// The archive is an ASP.NET form: read the page for its tokens and cookie, then post the date range.
async function referenceRates() {
  const page = "https://www.rbi.org.in/Scripts/ReferenceRateArchive.aspx";
  try {
    const first = await fetch(page, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const cookie = first.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const html = await first.text();
    const field = (n: string) => new RegExp(`name="${n}"[^>]*value="([^"]*)"`).exec(html)?.[1] ?? "";
    const now = new Date();
    const form = new URLSearchParams({
      __EVENTTARGET: "", __EVENTARGUMENT: "", __VIEWSTATE: field("__VIEWSTATE"), __VIEWSTATEGENERATOR: field("__VIEWSTATEGENERATOR"),
      __EVENTVALIDATION: field("__EVENTVALIDATION"), chkAll: "on",
      txtFromDate: ddmmyyyy(new Date(now.getTime() - REF_DAYS * 86_400_000)), txtToDate: ddmmyyyy(now), btnSubmit: " GO ",
    });
    const res = await fetch(page, {
      method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie, Referer: page },
    });
    if (!res.ok) { console.log(`rbi-reference-rates: fetch failed (HTTP ${res.status})`); return; }
    console.log(`rbi-reference-rates: ${await post("rbi-reference-rates", await res.text())}`);
  } catch (e) {
    console.log(`rbi-reference-rates: failed (${e instanceof Error ? e.message : String(e)})`);
  }
}

await feed("rbi-press", "https://www.rbi.org.in/pressreleases_rss.xml");
await sleep(GAP_MS);
await feed("rbi-notifications", "https://www.rbi.org.in/notifications_rss.xml");
await sleep(GAP_MS);
await feed("sebi", "https://www.sebi.gov.in/sebirss.xml");
await sleep(GAP_MS);
// NSE moved the API to nseindia.in (the .com address answers 301); fetch follows the redirect.
await feed("nse-circulars", "https://www.nseindia.com/api/circulars", {
  Referer: "https://www.nseindia.com/resources/exchange-communication-circulars", Accept: "application/json",
});
await sleep(GAP_MS);
await referenceRates();
await sleep(GAP_MS);
await fbil("fbil-tbill", "tbill/fetch?authenticated=false");
await sleep(GAP_MS);
await fbil("fbil-mibor", "ovnmibor/fetchgraphdata/3M");
await sleep(GAP_MS);
await fbil("fbil-mibor", "termmibor/fetchcommongraph/3M");
