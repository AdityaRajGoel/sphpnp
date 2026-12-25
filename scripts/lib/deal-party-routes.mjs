import { readSupabaseConfig } from './stock-routes.mjs';

/** Investors with the most value traded get a prerendered, sitemapped page, and so does any other
 *  with this many deals: people search for small, busy trading firms by name, and these pages
 *  have the best click rate on the site. The rest render in the browser. */
export const TOP_PARTIES = 300;
export const MIN_DEALS = 5;
export const MAX_BUSY_PARTIES = 600;
export const PARTY_INDEX_ROUTE = '/bulk-block-deals/investors';

/**
 * /bulk-block-deals/investors plus the top parties' pages. Slugs come from the
 * deal_parties view (see supabase/migrations/20261212180000_deal_parties.sql).
 * Until that migration is applied the view does not exist: the build then ships
 * without these pages (with a warning) instead of failing the whole site.
 */
export async function fetchDealPartyRoutes() {
  const { url, key } = readSupabaseConfig();
  const read = (query) => fetch(`${url}/rest/v1/deal_parties?select=slug&order=gross_value.desc&${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const answers = await Promise.all([read(`limit=${TOP_PARTIES}`), read(`deals=gte.${MIN_DEALS}&limit=${MAX_BUSY_PARTIES}`)]);
  const failed = answers.find((r) => !r.ok);
  if (failed) {
    console.warn(`deal_parties fetch failed: HTTP ${failed.status} - investor pages left out of this build`);
    return [];
  }
  const rows = (await Promise.all(answers.map((r) => r.json()))).flat();
  const slugs = [...new Set(rows.map((r) => String(r?.slug || '').trim()))]
    .filter((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
  if (slugs.length === 0) {
    console.warn('deal_parties returned no investors - investor pages left out of this build');
    return [];
  }
  return [PARTY_INDEX_ROUTE, ...slugs.map((slug) => `/bulk-block-deals/investor/${slug}`)];
}
