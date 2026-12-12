import { readSupabaseConfig } from './stock-routes.mjs';

/** Investors with the most value traded get a prerendered, sitemapped page; the rest render in the browser. */
export const TOP_PARTIES = 300;
export const PARTY_INDEX_ROUTE = '/bulk-block-deals/investors';

/**
 * /bulk-block-deals/investors plus the top parties' pages. Slugs come from the
 * deal_parties view (see supabase/migrations/20261212180000_deal_parties.sql).
 * Until that migration is applied the view does not exist: the build then ships
 * without these pages (with a warning) instead of failing the whole site.
 */
export async function fetchDealPartyRoutes() {
  const { url, key } = readSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/deal_parties?select=slug&order=gross_value.desc&limit=${TOP_PARTIES}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    console.warn(`deal_parties fetch failed: HTTP ${res.status} - investor pages left out of this build`);
    return [];
  }
  const rows = await res.json();
  const slugs = (Array.isArray(rows) ? rows : [])
    .map((r) => String(r.slug || '').trim())
    .filter((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
  if (slugs.length === 0) {
    console.warn('deal_parties returned no investors - investor pages left out of this build');
    return [];
  }
  return [PARTY_INDEX_ROUTE, ...slugs.map((slug) => `/bulk-block-deals/investor/${slug}`)];
}
