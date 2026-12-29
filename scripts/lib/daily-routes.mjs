import { readSupabaseConfig } from './stock-routes.mjs';

/** The dated /daily pages to pre-build: the latest sessions. Older ones render in the browser. */
export const DAILY_PAGES = 30;

export const dailyRoutesFrom = (rows) =>
  rows.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.trade_date ?? '')).map((r) => `/daily/${r.trade_date}`);

export async function fetchDailyRoutes() {
  const { url, key } = readSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/daily_editions?select=trade_date&order=trade_date.desc&limit=${DAILY_PAGES}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`daily_editions fetch failed: HTTP ${res.status}`);
  const routes = dailyRoutesFrom(await res.json());
  if (routes.length === 0) throw new Error('No rows in daily_editions: run sync-market-data {"dataset":"daily_edition"} first');
  return routes;
}

/** A page captured before its figures arrived would ship a skeleton to crawlers. */
export function assertDailyCaptured(route, html) {
  if (!html.includes('data-list-state="ready"')) throw new Error(`Prerender captured ${route} without its figures - refusing to ship it.`);
}
