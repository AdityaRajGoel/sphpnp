import { capBuckets, latestSession, type CapBucket } from "@/lib/home-movers";
import { priceSession } from "@/lib/price-session";
import { fetchUniverseFile } from "@/lib/universe-file";
import { readUniverseTable } from "@/lib/universe-table";
import { liteStock, withLite, type ScreenerStock } from "@/hooks/useScreenerStocks";
import { toQuotes } from "@/hooks/useScreenerUniverse";

export type MoversUniverse = { caps: Map<string, CapBucket>; session: ScreenerStock[]; /** The same stocks before the cut to one session. */ all: ScreenerStock[]; asOf: string };

/** Every quote the screener serves, live and end-of-day, cut to the freshest session. */
export async function loadMovers(): Promise<MoversUniverse> {
  const file = await fetchUniverseFile();
  const live = toQuotes(file ? file.quotes : await readUniverseTable("quotes"));
  const all = withLite(live, (file?.lite ?? []).map(liteStock));
  const session = latestSession(all);
  const asOf = session.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), "");
  // Sizes rank the whole universe, before the session cut, so a stock's bucket never depends on whether it has traded yet.
  return { caps: capBuckets(all), session, all, asOf };
}

/** Shared by every surface that ranks or sizes stocks, so they load it once. */
export const MOVERS_QUERY = { queryKey: ["home-movers"], queryFn: loadMovers, staleTime: 5 * 60_000, retry: 1 };

/** When the prices were true: a refresh after 3:30 pm still holds that session's close. */
export function tradedAt(refreshedAt: string): string | null {
  if (!refreshedAt) return null;
  const close = `${priceSession(refreshedAt)}T10:00:00.000Z`;
  return Date.parse(refreshedAt) > Date.parse(close) ? close : refreshedAt;
}
