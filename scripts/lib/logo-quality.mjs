// Pure checks for scripts/host-company-logos.mts: where a company's website and logo are
// declared, and whether an image is a usable logo. No network or disk, so it is unit-tested.
//
// Calibrated on the 1,143 logos the first job saved (19 Dec 2026): 62 were white marks on a
// transparent background (invisible on the white tile), 183 sat tiny inside untrimmed margins,
// and a few were wrong pictures - a food photo, a parked-domain registrar's logo, a partner
// badge. Colour flatness (share of pixels in the 8 most common colours) separated the photo
// (0.25) from real logos (0.34-0.95); between 0.30 and 0.45 a person has to look.

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const decode = (v) => v.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (w, c) => {
  const k = c.toLowerCase();
  if (k.startsWith("#x")) return String.fromCodePoint(parseInt(k.slice(2), 16));
  if (k.startsWith("#")) return String.fromCodePoint(parseInt(k.slice(1), 10));
  return ENTITIES[k] ?? w;
});

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5] ?? "");
  return out;
}

function absolute(href, base) {
  try {
    const u = new URL(String(href).trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

const unique = (list) => [...new Set(list.filter(Boolean))];

/** Hosts that are never a company's own website: exchanges, data sites, social networks. */
const NOT_COMPANY_SITE = /(^|\.)(nseindia\.com|bseindia\.com|screener\.in|google\.[a-z.]+|linkedin\.com|twitter\.com|x\.com|facebook\.com|youtube\.com|wikipedia\.org|moneycontrol\.com|sebi\.gov\.in)$/i;

/** The company's own link on a screener.in company page: the first anchor carrying the link icon. */
export function screenerWebsite(html) {
  for (const m of String(html).matchAll(/<a\b([^>]*)>\s*<i class="icon-link"><\/i>/gi)) {
    const href = absolute(attrs(m[1]).href ?? "", "https://www.screener.in/");
    if (!href) continue;
    if (NOT_COMPANY_SITE.test(new URL(href).hostname)) continue;
    return href;
  }
  return null;
}

const PARKED = /domain (is|may be) for sale|buy this domain|this domain has been registered|parked free|courtesy of namecheap|sedoparking|parkingcrew|bodis\.com|hugedomains|afternic|domain parking|is parked|\bnamecheap\b|godaddy\.com\/domains|\btogel\b|slot gacor|\bgacor\b|situs slot|judi online|casino online|sbobet|\bmaxwin\b/i;

/** A parked or for-sale domain: its "logo" is the registrar's, never the company's. */
/** Ignores the query string: sites add cache-busting versions to the same file. */
function sourceKey(url) {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`.toLowerCase();
  } catch {
    return String(url).toLowerCase();
  }
}

/**
 * Whether an image is one a person refused for this company on review (a partner's badge,
 * an award, a default icon). The nightly job would otherwise fetch the same file again.
 * @param {string} url
 * @param {{ rejected?: string[] } | undefined} entry
 */
export function isRefusedSource(url, entry) {
  const refused = entry?.rejected ?? [];
  if (refused.length === 0) return false;
  const key = sourceKey(url);
  return refused.some((r) => sourceKey(r) === key);
}

export function isParkedDomain(html) {
  return PARKED.test(String(html).slice(0, 200_000));
}

const ORG_TYPE = /^(Organization|Corporation|LocalBusiness|Brand|NewsMediaOrganization|FinancialService|BankOrCreditUnion|EducationalOrganization|MedicalOrganization)$/;

function logosIn(node, out) {
  if (Array.isArray(node)) {
    for (const n of node) logosIn(n, out);
    return;
  }
  if (!node || typeof node !== "object") return;
  const types = [].concat(node["@type"] ?? []);
  if (types.some((t) => ORG_TYPE.test(String(t)))) {
    for (const logo of [].concat(node.logo ?? [])) {
      if (typeof logo === "string") out.push(logo);
      else if (logo && typeof logo === "object") out.push(logo.url ?? logo.contentUrl ?? null);
    }
  }
  for (const v of Object.values(node)) if (v && typeof v === "object") logosIn(v, out);
}

/** Logos the site itself declares for its organisation in JSON-LD, the most deliberate source. */
export function jsonLdLogos(html, base) {
  const found = [];
  for (const m of String(html).matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      logosIn(JSON.parse(m[1]), found);
    } catch {
      /* a broken block is skipped; others still count */
    }
  }
  return unique(found.filter((u) => typeof u === "string").map((u) => absolute(u, base)));
}

const NOISE = new Set(["the", "limited", "ltd", "pvt", "private", "company", "co", "corporation", "corp", "india", "inc", "and", "of"]);
const BADGE = /partner|client|award|badge|certif|gartner|forbes|best[-_ ]?employer|great[-_ ]?place|gptw|ranking|recogni|iso[-_ ]?\d|accredit|member|sponsor|payment|visa|mastercard|rupay|google-play|app-store|appstore|playstore/i;
/** Partners' and suppliers' marks seen in headers (Microsoft for an IT partner, Motorola for a phone retailer). */
const OTHER_BRANDS = /\b(microsoft|motorola|google|amazon|aws|oracle|cisco|ibm|dell|samsung|apple|intel|nvidia|salesforce|sap|fiat|hyundai|toyota|honda|suzuki|tata|reliance|adani|nse|bse|sebi|nsdl|cdsl)\b/;
/** Header images that are never the logo: search, menu and arrow icons, banners and slides (a loan banner and a magnifier were picked once). */
const NOT_LOGO = /search|magnif|arrow|chevron|caret|prev|next|close|menu|hamburger|toggle|banner|slide|carousel|hero|promo|offer|loan|advert|\bads?\b|popup|whatsapp|facebook|twitter|linkedin|instagram|youtube|flag|lang|rbi|reserve[-_ ]?bank|beti|bachao|azadi|amrit|mahotsav|g20|swachh|digital[-_ ]?india|make[-_ ]?in[-_ ]?india|emblem|tiranga|har[-_ ]?ghar|years?[-_ ]|anniversary|jubilee|celebrat|store|shop|cart|locator|dealer|foundation|csr|caution|warning|alert|fraud|beware|nhai|grievance|portal|avatar|user|profile|account|login|sign-?in|mockup|ministry|govt|government|satyamev|ashoka|nabh|brcgs|utz|fssai|haccp|nabl|aatmanirbhar|atmanirbhar|bis-logo|isi-mark|isi-logo|recycl|made-from|eco-friendly|green-badge|exhibition|expo-|event|webinar|summit|conclave|carbon-neutral|co2|apeda|network-?solutions|godaddy|hostinger|bigrock|wordpress|wix|squarespace|shopify|responsible-?care|army|placeholder|no-image|default-image|dummy|rohs|\bce-mark|compliant|accredited|ecovadis|\bcii\b|ficci|assocham|chamber/i;

/** Words that name the company: from its name (4+ letters, no legal filler) and its domain. */
export function nameTokens(name, website) {
  const words = String(name).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !NOISE.has(w));
  let domain = [];
  try {
    const labels = new URL(website).hostname.replace(/^www\./, "").split(".");
    domain = [labels[0]].filter((l) => l.length >= 3);
  } catch {
    domain = [];
  }
  return unique([...words, ...domain]);
}

/**
 * Logo images on the page: those inside the first <header> with a "logo" hint, then any image
 * whose file name or alt text names the company and says "logo". Partner and award badges
 * (Gartner, ISO, payment marks) are left out: one of those was saved as a company's logo.
 */
export function headerLogoCandidates(html, base, tokens) {
  const text = String(html);
  const header = text.match(/<header\b[\s\S]*?<\/header>/i)?.[0] ?? "";
  const pick = (block, needName) => {
    const out = [];
    for (const [tag] of block.matchAll(/<img\b[^>]*>/gi)) {
      const a = attrs(tag);
      const src = a.src && !a.src.startsWith("data:") ? a.src : a["data-src"] ?? a["data-lazy-src"] ?? "";
      if (!src) continue;
      const hint = `${src} ${a.alt ?? ""} ${a.class ?? ""} ${a.id ?? ""}`.toLowerCase();
      // Refusal words are looked for outside the company's own name ("Eco Recycling" is not a
      // recycling badge), while a search icon under /infosys-web/ is still a search icon.
      const bare = tokens.reduce((h, t) => h.split(t).join(" "), hint.replace(/logo/g, ""));
      if (BADGE.test(bare) || NOT_LOGO.test(bare)) continue;
      // Another company's mark (a partner, a brand it sells), unless it is this company's own name.
      const brand = hint.match(OTHER_BRANDS)?.[1];
      if (brand && !tokens.some((t) => t === brand || t.startsWith(brand))) continue;
      // An image must say it is the logo; a company name in its path alone (search.svg under
      // /infosys-web/) is not enough. Outside the header it must also name the company.
      if (!/logo/.test(hint)) continue;
      const named = tokens.some((t) => hint.includes(t));
      if (!needName || named) out.push(absolute(src, base));
    }
    return out;
  };
  return unique([...pick(header, false).slice(0, 2), ...pick(text, true).slice(0, 2)]);
}

/** The web app manifest's address, if the page links one. */
export function manifestHref(html, base) {
  for (const [tag] of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(tag);
    if ((a.rel ?? "").toLowerCase().split(/\s+/).includes("manifest") && a.href) return absolute(a.href, base);
  }
  return null;
}

const declared = (sizes) => (/\bany\b/i.test(sizes ?? "") ? 512 : Math.max(0, ...[...String(sizes ?? "").matchAll(/(\d+)x(\d+)/gi)].map((m) => Math.min(+m[1], +m[2]))));

/** Manifest icons of 96px or more, largest first. */
export function manifestIcons(json, manifestUrl) {
  const icons = Array.isArray(json?.icons) ? json.icons : [];
  return unique(icons
    .map((i) => ({ url: absolute(i?.src ?? "", manifestUrl), size: declared(i?.sizes) || (/\.svg(\?|$)/i.test(i?.src ?? "") ? 512 : 0) }))
    .filter((i) => i.url && i.size >= 96)
    .sort((a, b) => b.size - a.size)
    .map((i) => i.url));
}

/** Tile geometry: 128px with 6px padding, so a mark has 116px each way. */
const INNER = 116;
/**
 * Thinner than this once fitted, a wordmark cannot be read on the tile. Height alone cannot tell a
 * bold 18px wordmark (Lodha, fine) from small type beside an emblem (PTC, 28px, unreadable): those
 * are caught in the visual review, not here (Dec 2026).
 */
const MIN_FITTED_HEIGHT = 14;

/**
 * Whether measured pixels make a usable logo. `darkShare` / `lightShare` are the shares of the
 * image that are visible and not near-white / visible and near-white; `top8` is colour flatness;
 * contentW/H the mark's size once empty margins are trimmed.
 */
/** Average brightness (0-255) of a mark's visible pixels above which it is too pale for a white tile. */
const PALE_LUM = 205;

export function assessLogo(m) {
  const w = m.width ?? 0, h = m.height ?? 0;
  if (!m.vector && (Math.max(w, h) < 96 || Math.min(w, h) < 32)) return { ok: false, reason: "too small", score: 0 };
  if ((m.darkShare ?? 0) + (m.lightShare ?? 0) < 0.01) return { ok: false, reason: "blank", score: 0 };
  if ((m.top8 ?? 1) < 0.3) return { ok: false, reason: "photo", score: 0 };
  // The mark itself, not just the file, must be big enough: a 40px mark in a 200px file is enlarged 3x and blurs.
  if (!m.vector && Math.max(m.contentW ?? w, m.contentH ?? h) < 64) return { ok: false, reason: "mark too small", score: 0 };
  const aspect = Math.max(1, m.contentW ?? w) / Math.max(1, m.contentH ?? h);
  const fittedHeight = aspect >= 1 ? INNER / aspect : INNER;
  if (fittedHeight < MIN_FITTED_HEIGHT) return { ok: false, reason: "too thin", score: 0 };
  // White marks, and pale grey ones (Aether's), go on a dark tile; on white they all but vanish.
  const needsDark = ((m.darkShare ?? 0) < 0.02 && (m.lightShare ?? 0) >= 0.02) || (m.meanLum ?? 0) > PALE_LUM;
  // A whole logo has margin on every side or is cropped tight on every side; one that runs off
  // one to three edges is part of a sprite or a cut image ("Infc" for Infosys, Dec 2026).
  const cut = (m.edges ?? 0) >= 1 && (m.edges ?? 0) <= 3;
  const review = (m.top8 ?? 1) < 0.45 || cut;
  let score = 60;
  score += aspect <= 1.6 ? 25 : aspect <= 3 ? 10 : 0;
  score += (m.top8 ?? 0) >= 0.6 ? 10 : 0;
  if (review) score -= 20;
  return { ok: true, score, needsDark, review };
}

/**
 * 64-bit difference hashes (scripts/lib/logo-image.mts dHash, taken of the drawn 128px tile) of
 * icons that are never a company's logo: framework default favicons, a globe, an empty frame, a
 * document glyph. Each was once saved as a company logo (Dec 2026).
 */
const GENERIC_ICONS = [
  { hash: "f0e88ed496b2f870", rgb: [209, 12, 58], what: "Angular default favicon" },
  { hash: "68ccd4454dd4cc68", rgb: [145, 145, 145], what: "a globe (CMS default)" },
  { hash: "0101010101010101", rgb: [31, 41, 56], what: "an empty square frame" },
  { hash: "d8b4e2e2e2a2e260", rgb: [80, 105, 177], what: "a document / checklist glyph" },
  { hash: "cc336969696933cc", rgb: [61, 107, 242], what: "Bootstrap's B, blue" },
  { hash: "e08c969696968ee0", rgb: [91, 66, 126], what: "Bootstrap's B, purple" },
  { hash: "c8c1a4cc7c6a6abc", rgb: [77, 169, 206], what: "stock gears clip art" },
  { hash: "8ad48a8e8e8ce28c", rgb: [45, 53, 59], what: "Webflow default favicon" },
  { hash: "70e0aacc8696c070", rgb: [7, 7, 7], what: "Vercel default favicon" },
  { hash: "28f0cc0e15c4be1a", rgb: [206, 206, 206], what: "a camera add-photo placeholder" },
  { hash: "c0828282828282c0", rgb: [67, 67, 67], what: "a hamburger menu icon" },
  { hash: "b2cc8eb2aab286c4", rgb: [19, 19, 19], what: "a generic home icon" },
  { hash: "8090b6a6ae9ed482", rgb: [58, 58, 58], what: "a \"DEFAULT APP\" icon" },
  { hash: "4c54d45554d4544c", rgb: [109, 223, 250], what: "React's atom (Create React App default)" },
  { hash: "71e8cc9696cce871", rgb: [59, 59, 59], what: "a black ring placeholder" },
  { hash: "a296ce2a320eb68a", rgb: [233, 115, 107], what: "Gmail's envelope icon" },
  { hash: "f0e8696da4b6d2f0", rgb: [100, 99, 98], what: "WordPress default icon, grey" },
  { hash: "f0e8696da4b692f0", rgb: [43, 136, 173], what: "WordPress default icon, blue" },
  { hash: "9878ecc088e8c0ec", rgb: [13, 13, 13], what: "Apple's logo (a default touch icon)" },
  { hash: "e8f0d4be9a8acce8", rgb: [226, 33, 45], what: "a white rooster on red (a web host's default; three companies wore it)" },
];
/** Mean colour (of non-white pixels) within this distance counts as the same icon. */
const MAX_COLOUR_DISTANCE = 90;
const MAX_HASH_DISTANCE = 6;

function hammingHex(a, b) {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/**
 * True when a drawn tile looks like a known generic icon: its dHash within a few bits and, when
 * its mean colour is given, a similar colour (shape alone matched a navy "A" to Angular's red shield).
 */
export function isGenericIcon(hashHex, rgb) {
  if (!/^[0-9a-f]{16}$/i.test(String(hashHex))) return false;
  return GENERIC_ICONS.some((g) => hammingHex(g.hash, hashHex) <= MAX_HASH_DISTANCE
    && (!rgb || Math.hypot(rgb[0] - g.rgb[0], rgb[1] - g.rgb[1], rgb[2] - g.rgb[2]) <= MAX_COLOUR_DISTANCE));
}
