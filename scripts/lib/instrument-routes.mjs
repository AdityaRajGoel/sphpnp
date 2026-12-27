import { instrumentPath } from '../../supabase/functions/_shared/market-catalog.ts';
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
  const res = await fetch(`${url}/rest/v1/world_instruments?select=symbol&stats=not.is.null`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`world_instruments fetch failed: HTTP ${res.status}`);
  const routes = instrumentRoutes(await res.json());
  if (routes.length === 0) throw new Error('No instruments in world_instruments: run sync-world {"step":"prices"} first');
  return routes;
}
