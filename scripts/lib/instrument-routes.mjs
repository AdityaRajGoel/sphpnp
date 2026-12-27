import { instrumentPath } from '../../supabase/functions/_shared/market-catalog.ts';
import { pages } from './lite-stock-page.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/**
 * One page per foreign index, company, commodity, currency, bond and coin that has
 * figures stored by sync-world. The catalog says where each lives; the table says
 * which have anything to show, so a symbol Yahoo stopped answering for gets no page.
 */
export function instrumentRoutes(rows) {
  return rows.map((r) => instrumentPath(r.symbol)).filter(Boolean).sort();
}

export async function fetchInstrumentRoutes() {
  const { url, key } = readSupabaseConfig();
  // Since 28 Dec 2026 the table also holds companies outside the catalog, thousands of them, so one answer is not all.
  const rows = await pages('world_instruments?select=symbol&stats=not.is.null&order=symbol', { apikey: key, Authorization: `Bearer ${key}` }, url);
  const routes = instrumentRoutes(rows);
  if (routes.length === 0) throw new Error('No instruments in world_instruments: run sync-world {"step":"prices"} first');
  return routes;
}
