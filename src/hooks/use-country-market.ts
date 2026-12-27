import { useParams } from "react-router-dom";
import { marketBySlug, type Market } from "@/lib/market-pages";
import { hasStocks } from "@/lib/world-stocks";

/**
 * Which country a company page is about. The same page serves the whole world
 * (/global-markets/movers) and one country (/global-markets/japan/movers).
 * `missing` is an address with a country we have no company list for.
 */
export function useCountryMarket(): { market: Market | null; missing: boolean; /** "Japan", or "the world" in a sentence. */ place: string } {
  const { market: slug } = useParams();
  const market = slug && hasStocks(slug) ? marketBySlug(slug) : null;
  return { market, missing: !!slug && !market, place: market?.name ?? "the world" };
}
