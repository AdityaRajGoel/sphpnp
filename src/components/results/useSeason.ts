import { useQuery } from "@tanstack/react-query";
import { istToday } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { fetchSeason } from "@/lib/results-season";

export function useSeason() {
  const today = istToday();
  return useQuery({ queryKey: ["results-season", today], queryFn: () => fetchSeason(today), staleTime: 30 * 60_000, enabled: !isPrerender() });
}
