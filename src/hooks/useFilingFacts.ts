import { useQuery } from "@tanstack/react-query";
import { loadFilingFacts, type FilingFacts } from "@/lib/filing-facts";

const STALE_MS = 60 * 60_000;

/** Facts from a company's exchange filings. Null while loading and on failure: the cards are extras, so the page simply goes without them. */
export function useFilingFacts(symbol: string | undefined): FilingFacts | null {
  const { data } = useQuery({
    queryKey: ["filing-facts", symbol?.toUpperCase()],
    queryFn: () => loadFilingFacts(symbol!.toUpperCase()),
    enabled: Boolean(symbol),
    staleTime: STALE_MS,
  });
  return data ?? null;
}
