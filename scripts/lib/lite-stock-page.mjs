import fs from 'fs';
import path from 'path';
import { fetchLiteStockRoutes, readSupabaseConfig } from './stock-routes.mjs';
import { routeToFilePath } from './route-paths.mjs';

/**
 * Static pages for the ~2,400 long-tail NSE stocks (no puppeteer). Until now
 * nginx answered them with the raw SPA shell: noindex, the homepage title, no
 * canonical. Each gets a real head and a crawler-readable block cut from that
 * same shell with string templating, from one batched read of nse_securities
 * and the latest bhavcopy. The SPA still boots over it and renders the full page.
 */
const SITE = 'https://www.sphpnp.com';
const BRAND = 'Rajat Finance';
const TITLE_MAX = 60;
const PAGE_SIZE = 1000; // PostgREST's row cap
const OG_IMAGE = `${SITE}/og-rajat-finance-2026-11.jpg`;

export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Name, ticker, "share price", then the brand only while it still fits; the name gives way last. */
export function liteStockTitle(name, symbol) {
  if (!name) return `${symbol} share price | ${BRAND}`;
  const tail = ` (${symbol}) share price`;
  const short = name.replace(/\s+(?:limited|ltd\.?)$/i, '');
  for (const title of [`${name}${tail} | ${BRAND}`, `${name}${tail}`, `${short}${tail}`]) {
    if (title.length <= TITLE_MAX) return title;
  }
  // Cut at a word: "Caliber Mining and Logis…" reads as broken.
  const cut = short.slice(0, Math.max(1, TITLE_MAX - tail.length - 1));
  return `${(/\s/.test(cut) ? cut.replace(/[\s,&-]+\S*$/, '').replace(/(?:[\s,&-]+(?:of|and|the|for|in))+$/i, '') : cut).trimEnd()}…${tail}`;
}

const rupees = (v) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) =>
  new Date(`${iso}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

/** "closed at ₹x on 9 Dec 2026, +1.2% on the day" - only the parts the data holds. */
export function priceFact({ close, prevClose, date }) {
  if (!Number.isFinite(close) || close <= 0 || !date) return null;
  let s = `closed at ${rupees(close)} on ${day(date)}`;
  if (Number.isFinite(prevClose) && prevClose > 0) {
    const pct = ((close - prevClose) / prevClose) * 100;
    s += `, ${pct > 0 ? '+' : ''}${pct.toFixed(2)}% on the day`;
  }
  return s;
}

/** The raw shell with a real head and a visible-to-crawlers block. No noindex. */
export function renderLiteStockPage(shell, { symbol, name, board, close, prevClose, date }) {
  const label = name || symbol;
  const url = `${SITE}/stock/${encodeURIComponent(symbol)}`;
  const title = liteStockTitle(name, symbol);
  const fact = priceFact({ close, prevClose, date });
  const exchange = board === 'sme' ? 'NSE Emerge (SME)' : 'NSE';
  const description =
    `${label} (NSE: ${symbol}) ${fact ? `${fact}. ` : 'share price, '}` +
    `52-week range, returns and delivery % from NSE's daily data.`;

  return fillShell(shell, { title, description, url }, block(label, symbol, exchange, fact), symbol);
}

const block = (label, symbol, exchange, fact) =>
  `<noscript>
    <h1>${escapeHtml(label)} (${escapeHtml(symbol)}) share price</h1>
    <p>${escapeHtml(label)} is listed on ${exchange} as ${escapeHtml(symbol)}${fact ? ` and ${escapeHtml(fact)}` : ''}. The page carries the 52-week range, returns, volume and delivery percentage from NSE's daily data, with the company's results, shareholding, documents, filings and news where they are available. Information only, not investment advice.</p>
    <nav>
      <ul>
        <li><a href="/screener">Stock screener</a></li>
        <li><a href="/indices">NSE indices and sectors</a></li>
        <li><a href="/52-week-tracker">52 week high and low tracker</a></li>
        <li><a href="/open-account">Open a demat and trading account</a></li>
      </ul>
    </nav>
  </noscript>`;

/** The raw shell with one page's head, and what the page says for readers without scripts. */
export function fillShell(shell, { title, description, url }, noscript, what) {
  const head = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />',
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<link rel="alternate" hreflang="en-IN" href="${escapeHtml(url)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(url)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${BRAND}" />`,
    '<meta property="og:locale" content="en_IN" />',
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
  ].join('\n    ');

  const out = shell
    .replace(/<title[^>]*>[^<]*<\/title>/i, () => head)
    .replace(/<noscript>[\s\S]*?<\/noscript>/i, () => noscript);
  if (!out.includes('rel="canonical"') || !out.includes('<h1>')) {
    throw new Error(`Could not template the lighter page for ${what}: the shell has no <title> or <noscript>.`);
  }
  return out;
}

/** Every row of a query, past PostgREST's limit of 1,000 an answer. The query needs an order. */
export async function pages(path_, headers, url) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const res = await fetch(`${url}/rest/v1/${path_}&limit=${PAGE_SIZE}&offset=${from}`, { headers });
    if (!res.ok) throw new Error(`${path_.split('?')[0]} fetch failed: HTTP ${res.status}`);
    const batch = await res.json();
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

/** Every lighter-page symbol with its name and, where the latest bhavcopy has it, its close. */
export async function fetchLiteStockData() {
  const { url, key } = readSupabaseConfig();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const symbols = (await fetchLiteStockRoutes()).map((r) => decodeURIComponent(r.slice('/stock/'.length)));
  const securities = await pages('nse_securities?select=symbol,name,board&order=symbol', headers, url);
  const latestRes = await fetch(`${url}/rest/v1/eq_eod?select=trade_date&exchange=eq.NSE&order=trade_date.desc&limit=1`, { headers });
  if (!latestRes.ok) throw new Error(`eq_eod latest date fetch failed: HTTP ${latestRes.status}`);
  const latest = (await latestRes.json())[0]?.trade_date;
  const bars = latest
    ? await pages(`eq_eod?select=symbol,close,prev_close&exchange=eq.NSE&trade_date=eq.${latest}&order=symbol`, headers, url)
    : [];
  const secBy = new Map(securities.map((s) => [s.symbol, s]));
  const barBy = new Map(bars.map((b) => [b.symbol, b]));
  return symbols
    .filter((symbol) => secBy.has(symbol)) // an unknown symbol keeps the noindex shell
    .map((symbol) => {
      const s = secBy.get(symbol);
      const b = barBy.get(symbol);
      return { symbol, name: s.name, board: s.board, close: b ? Number(b.close) : null, prevClose: b?.prev_close != null ? Number(b.prev_close) : null, date: b ? latest : null };
    });
}

/** Writes dist/stock/<SYMBOL>.html for every lighter-page symbol; returns the count. */
export async function writeLiteStockPages(shell, distDir, skip = new Set()) {
  const stocks = (await fetchLiteStockData()).filter((s) => !skip.has(s.symbol));
  if (stocks.length === 0) throw new Error('No lighter stock pages to write - refusing to ship without them.');
  for (const s of stocks) {
    const file = path.join(distDir, routeToFilePath(`/stock/${encodeURIComponent(s.symbol)}`));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderLiteStockPage(shell, s));
  }
  return stocks.length;
}
