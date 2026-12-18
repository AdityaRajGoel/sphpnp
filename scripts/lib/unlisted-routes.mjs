import { readSupabaseConfig } from './stock-routes.mjs';

/**
 * One page per unlisted company (/unlisted-space/:slug), from the dealer feed and our
 * own list. The slug is the company key the nightly sync groups quotes by; this copy of
 * matchKey (supabase/functions/_shared/unlisted-sources.ts) is held to it by a test,
 * because the build runs in plain Node and cannot import the TypeScript original.
 */
/** Copy of COMPANY_ALIASES in supabase/functions/_shared/unlisted-sources.ts (parity-tested). */
export const COMPANY_ALIASES = {
  "orbis-financials": "orbis-financial",
  "chennai-super-kings": "chennai-super-kings-cricket",
  "care-health-insurance-religare": "care-health-insurance",
  "religare-health-insurance": "care-health-insurance",
  "polymatech": "polymatech-electronics",
  "metropolitan-exchange-of-india": "metropolitan-exchange",
  "gfcl-ev": "gfcl-ev-products",
  "csk": "chennai-super-kings-cricket",
  "ncdex": "national-commodity-derivatives-exchange",
  // The exchange's own listed name ("National Stock Exchange of India", BSE since 24 Sep 2026; "stock" is a filler word).
  "national-exchange-of-india": "nse-india",
};

export function unlistedSlug(name) {
  const key = rawKey(name);
  return COMPANY_ALIASES[key] ?? key;
}

function rawKey(name) {
  return String(name)
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/\b(unlisted|pre-?ipo)\b/g, ' ')
    .replace(/\b(shares?|equity|stock|price)\b/g, ' ')
    .replace(/\b(limited|ltd|private|pvt|inc|corporation|corp)\b/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

/** Company routes; an empty list (with a warning) rather than a failed build if the feed is down. */
export async function fetchUnlistedRoutes() {
  const { url, key } = readSupabaseConfig();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const names = [];
  for (const query of ['unlisted_market_quotes?select=company_name&limit=1000', 'unlisted_shares?select=name&is_active=eq.true&limit=500']) {
    const res = await fetch(`${url}/rest/v1/${query}`, { headers });
    if (!res.ok) {
      console.warn(`${query.split('?')[0]} fetch failed: HTTP ${res.status} - its unlisted company pages left out of this build`);
      continue;
    }
    const rows = await res.json();
    for (const row of Array.isArray(rows) ? rows : []) names.push(row.company_name ?? row.name ?? '');
  }
  const slugs = [...new Set(names.map(unlistedSlug))].filter((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)).sort();
  return slugs.map((slug) => `/unlisted-space/${slug}`);
}

/** The company page marks itself data-unlisted-state="ready" once its company has rendered (noindex until then). */
export function assertUnlistedPageCaptured(route, html) {
  if (!html.includes('data-unlisted-state="ready"')) {
    throw new Error(`Prerender captured ${route} before its company rendered - refusing to ship a skeleton page.`);
  }
  if (/<meta[^>]+name="robots"[^>]+content="noindex/i.test(html)) {
    throw new Error(`Prerender captured ${route} with a noindex robots tag - refusing to ship an unindexable page.`);
  }
}
