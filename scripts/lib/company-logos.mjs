// Pure helpers for scripts/host-company-logos.mts: which icon to try on a company's
// homepage, whether an address is safe to fetch, unpacking .ico files, and matching
// listed IPOs to their stock. No network or disk here, so it is unit-tested directly.

/** Re-fetch a logo we have after this long, and retry a company that had none after this long. */
export const REFRESH_DAYS = 30;
export const RETRY_DAYS = 7;
const DAY_MS = 86_400_000;

/** Words that do not tell two companies apart, dropped before names are compared. */
const NAME_NOISE = /\b(the|limited|ltd|pvt|private|company|co|corporation|corp|inc|india)\b/g;

/** "Tempsens Instruments (India) Limited" and "Tempsens Instruments (India)" -> "tempsens instruments". */
export function normaliseCompanyName(name) {
  return String(name)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(NAME_NOISE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Listed IPOs whose name matches exactly one stock that has a logo: { [ipo slug]: symbol }.
 * A name two stocks share is left out rather than guessed.
 */
export function matchIposToSymbols(ipos, securities, symbolsWithLogos) {
  const byName = new Map();
  for (const s of securities) {
    if (!symbolsWithLogos.has(s.symbol)) continue;
    const key = normaliseCompanyName(s.name);
    if (!key) continue;
    byName.set(key, byName.has(key) ? null : s.symbol);
  }
  const out = {};
  for (const ipo of ipos) {
    const symbol = byName.get(normaliseCompanyName(ipo.name));
    if (symbol) out[ipo.slug] = symbol;
  }
  return out;
}

/**
 * Due for a fetch: never tried, a logo older than REFRESH_DAYS, or a miss older than RETRY_DAYS.
 * Never one a person reviewed (`reviewed: true`, a chosen logo or a "no logo" decision): an automatic
 * pick replaced reviewed logos with wrong ones about one time in six.
 */
export function isDue(entry, now = Date.now()) {
  if (entry?.reviewed === true) return false;
  if (!entry || typeof entry.at !== "string") return true;
  const age = now - Date.parse(entry.at);
  if (!Number.isFinite(age)) return true;
  return age > (entry.ok ? REFRESH_DAYS : RETRY_DAYS) * DAY_MS;
}

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };

/** Attribute values as the browser reads them: Next.js logo links carry &amp; and 400 without decoding. */
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (whole, code) => {
    const c = code.toLowerCase();
    if (c.startsWith("#x")) return String.fromCodePoint(parseInt(c.slice(2), 16));
    if (c.startsWith("#")) return String.fromCodePoint(parseInt(c.slice(1), 10));
    return ENTITIES[c] ?? whole;
  });
}

function parseAttributes(tag) {
  const attrs = {};
  for (const m of tag.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? "");
  }
  return attrs;
}

function largestDeclaredSize(sizes) {
  if (!sizes) return 0;
  if (/\bany\b/i.test(sizes)) return 512;
  return Math.max(0, ...[...sizes.matchAll(/(\d+)x(\d+)/gi)].map((m) => Math.min(Number(m[1]), Number(m[2]))));
}

function absolute(href, base) {
  try {
    const url = new URL(href.trim(), base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Icon URLs to try for a homepage, best first: declared touch icons and large icons,
 * then the header's logo image, then the conventional paths. Square icons are preferred
 * because the logo sits in a square tile; the header logo is often a wide wordmark.
 */
export function iconCandidates(html, pageUrl) {
  const scored = [];
  for (const [tag] of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const a = parseAttributes(tag);
    const rel = (a.rel ?? "").toLowerCase();
    if (!a.href || !/\bicon\b|apple-touch-icon/.test(rel) || /mask-icon/.test(rel)) continue;
    const declared = largestDeclaredSize(a.sizes);
    const svg = /svg/i.test(a.type ?? "") || /\.svg(\?|$)/i.test(a.href);
    const size = declared || (svg ? 512 : rel.includes("apple-touch-icon") ? 180 : 32);
    // The touch-icon bonus only breaks ties: a declared larger icon still wins over an assumed 180px.
    scored.push({ href: a.href, score: size + (rel.includes("apple-touch-icon") ? 5 : 0) });
  }
  for (const [tag] of String(html).matchAll(/<img\b[^>]*>/gi)) {
    const a = parseAttributes(tag);
    const hint = `${a.src ?? ""} ${a.alt ?? ""} ${a.class ?? ""} ${a.id ?? ""}`.toLowerCase();
    if (a.src && !a.src.startsWith("data:") && /\blogo/.test(hint)) {
      scored.push({ href: a.src, score: 150 });
      break; // the first logo image is the header's; later ones are partners and awards
    }
  }
  scored.push({ href: "/apple-touch-icon.png", score: 140 }, { href: "/favicon.ico", score: 10 });
  const seen = new Set();
  return scored
    .sort((x, y) => y.score - x.score)
    .map((c) => absolute(c.href, pageUrl))
    .filter((u) => u && !seen.has(u) && seen.add(u));
}

/** Loopback, private, link-local, carrier-grade NAT, multicast and reserved ranges: never fetched. */
export function isPrivateAddress(address) {
  const ip = String(address).toLowerCase();
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 198 && (b === 18 || b === 19));
  }
  return ip === "::" || ip === "::1" || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || /^ff/.test(ip);
}

/**
 * The largest PNG image inside a .ico file, or null. Modern icons embed PNG; the old
 * bitmap entries are small (16-48px) and below the size we keep, so they are skipped.
 */
export function largestPngInIco(buf) {
  if (!buf || buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16;
    if (entry + 16 > buf.length) break;
    const size = buf.readUInt32LE(entry + 8);
    const offset = buf.readUInt32LE(entry + 12);
    if (offset + size > buf.length || size < 8) continue;
    const data = buf.subarray(offset, offset + size);
    const isPng = data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
    const width = buf[entry] || 256;
    if (isPng && (!best || width > best.width)) best = { width, data };
  }
  return best ? Buffer.from(best.data) : null;
}

const MAX_ICO_SIDE = 512;

/** One 24- or 32-bit bitmap .ico entry as top-down RGBA, or null for other depths. */
function decodeIcoBitmap(dib) {
  if (dib.length < 40 || dib.readUInt32LE(0) !== 40 || dib.readUInt32LE(16) !== 0) return null;
  const width = dib.readInt32LE(4);
  const height = dib.readInt32LE(8) / 2;
  const bits = dib.readUInt16LE(14);
  if (!(bits === 32 || bits === 24) || width < 1 || width > MAX_ICO_SIDE || height < 1 || height > MAX_ICO_SIDE || !Number.isInteger(height)) return null;
  const stride = Math.ceil((width * bits) / 32) * 4;
  const maskStride = Math.ceil(width / 32) * 4;
  const pixels = 40;
  const mask = pixels + stride * height;
  if (mask + maskStride * height > dib.length) return null;
  const out = Buffer.alloc(width * height * 4);
  let anyAlpha = false;
  for (let y = 0; y < height; y++) {
    const src = pixels + (height - 1 - y) * stride;
    for (let x = 0; x < width; x++) {
      const p = src + x * (bits / 8);
      const o = (y * width + x) * 4;
      out[o] = dib[p + 2];
      out[o + 1] = dib[p + 1];
      out[o + 2] = dib[p];
      out[o + 3] = bits === 32 ? dib[p + 3] : 255;
      if (bits === 32 && dib[p + 3]) anyAlpha = true;
    }
  }
  // 24-bit icons, and 32-bit ones saved with an empty alpha channel, use the 1-bit AND mask.
  if (!anyAlpha) {
    for (let y = 0; y < height; y++) {
      const row = mask + (height - 1 - y) * maskStride;
      for (let x = 0; x < width; x++) {
        const transparent = (dib[row + (x >> 3)] >> (7 - (x & 7))) & 1;
        out[(y * width + x) * 4 + 3] = transparent ? 0 : 255;
      }
    }
  }
  return { data: out, width, height };
}

/**
 * The largest old-style bitmap image in a .ico file as RGBA, or null. Some company
 * icons (aal.ico at 95 KB) hold a large 32-bit bitmap and no PNG at all.
 */
export function largestBitmapInIco(buf) {
  if (!buf || buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16;
    if (entry + 16 > buf.length) break;
    const size = buf.readUInt32LE(entry + 8);
    const offset = buf.readUInt32LE(entry + 12);
    if (offset + size > buf.length || size < 40) continue;
    const width = buf[entry] || 256;
    if (best && width <= best.width) continue;
    const decoded = decodeIcoBitmap(buf.subarray(offset, offset + size));
    if (decoded) best = decoded;
  }
  return best;
}

/** The same site with "www." added or removed; null for other subdomains. Some company
 *  certificates (and DNS records) cover only one of the two. */
export function alternateHost(url) {
  const u = new URL(url);
  const labels = u.hostname.split(".");
  if (u.hostname.startsWith("www.")) u.hostname = u.hostname.slice(4);
  else if (labels.length === 2 || (labels.length === 3 && /^(co|com|net|org|in|ac|gov)$/.test(labels[1]) && labels[2].length === 2)) u.hostname = `www.${u.hostname}`;
  else return null;
  return u.href;
}

/** Symbols are written as file names: only the characters NSE symbols use. */
export function safeSymbol(symbol) {
  return /^[A-Z0-9&_.-]{1,20}$/.test(symbol) && !symbol.startsWith(".") ? symbol : null;
}

/** Mail hosts and IPO registrars: an address at one of these says nothing about the company's own site. */
const NOT_COMPANY_DOMAINS = /(^|\.)(gmail|googlemail|yahoo|ymail|rediffmail|rediff|hotmail|outlook|live|msn|icloud|me|aol|zoho|protonmail|proton|yandex|mail|inbox|bigshareonline|linkintime|in\.mpms\.mufg|kfintech|karvy|skylinerta|cameoindia|purvashare|maashitla|integratedregistry|beetalfinancial|mufg)\.[a-z.]+$/i;

/**
 * The website of an IPO's company, read from the issue page's "Contact Details" lines: a
 * website line if there is one, else the domain of its email, as https://<host>/. Null for a
 * free-mail or registrar address, which would fetch someone else's logo.
 * @param {string[]} lines
 * @returns {string | null}
 */
export function ipoWebsite(lines) {
  const url = lines.map((l) => /\bhttps?:\/\/[^\s/]+/i.exec(l)?.[0] ?? /\bwww\.[a-z0-9-]+(\.[a-z0-9-]+)+/i.exec(l)?.[0]).find(Boolean);
  if (url) {
    const host = url.replace(/^https?:\/\//i, "").toLowerCase();
    return NOT_COMPANY_DOMAINS.test(host) ? null : `https://${host}/`;
  }
  for (const line of lines) {
    const domain = /[\w.+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i.exec(line)?.[1]?.toLowerCase();
    if (domain && !NOT_COMPANY_DOMAINS.test(domain)) return `https://${domain}/`;
  }
  return null;
}

/**
 * The file name (without .webp) of an IPO's own logo: "ipo-<slug>", so it can never collide
 * with an NSE symbol's file. Null for a slug that is not plain lowercase words and dashes.
 * @param {string} slug
 * @returns {string | null}
 */
export function ipoLogoName(slug) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? `ipo-${slug}` : null;
}

/** Google's public favicon service for a site, at the size we keep: the fallback when the site
 *  refuses us (HTTP 403 from bot shields) or has no icon of at least MIN_PX. */
export function faviconServiceUrl(website) {
  const host = new URL(website).hostname.replace(/^www\./, "");
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
}

const ISIN = /^IN[A-Z0-9]{10}$/;

/** SPARQL for companies' official websites (Wikidata P856) by ISIN (P946). Only well-formed
 *  Indian ISINs go into the query, so nothing from the database can change its shape. */
export function wikidataWebsiteQuery(isins) {
  const values = isins.filter((i) => ISIN.test(i)).map((i) => `"${i}"`).join(" ");
  return `SELECT ?isin ?site WHERE { VALUES ?isin { ${values} } ?c wdt:P946 ?isin; wdt:P856 ?site. }`;
}

/** isin -> website from a SPARQL JSON answer: web links only, https preferred. */
export function parseWikidataWebsites(json) {
  const out = new Map();
  for (const b of json?.results?.bindings ?? []) {
    const isin = b?.isin?.value;
    const site = b?.site?.value;
    if (!isin || typeof site !== "string" || !/^https?:\/\//i.test(site)) continue;
    const prior = out.get(isin);
    if (!prior || (!prior.startsWith("https:") && site.startsWith("https:"))) out.set(isin, site);
  }
  return out;
}
