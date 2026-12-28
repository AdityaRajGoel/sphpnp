import { useQuery } from "@tanstack/react-query";
import { loadAnnualFacts, type AnnualFacts } from "@/lib/annual-report";

const STALE_MS = 60 * 60_000;

/** Null while loading and on failure: the sections are extras, so the page simply goes without them. */
export function useAnnualFacts(symbol: string | undefined): AnnualFacts | null {
  const key = symbol?.toUpperCase();
  const { data } = useQuery({ queryKey: ["annual-report-facts", key], queryFn: () => loadAnnualFacts(key!), enabled: Boolean(key), staleTime: STALE_MS, retry: 1 });
  return data ?? null;
}
