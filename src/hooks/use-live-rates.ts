import { useQuery } from "@tanstack/react-query";
import { getLiveRates } from "@/lib/market-pages";
import { isPrerender } from "@/lib/prerender";

const REFRESH_MS = 60_000;

/** Currency rates, refreshed every minute while the page is in view. Never baked into the static HTML. */
export function useLiveRates() {
  return useQuery({ queryKey: ["live-rates"], queryFn: getLiveRates, enabled: !isPrerender(), staleTime: REFRESH_MS, refetchInterval: REFRESH_MS, retry: 1 });
}
