import { useQuery } from "@tanstack/react-query";
import { loadCompanyEvents, type CompanyEvents } from "@/lib/company-events";

const STALE_MS = 60 * 60_000;

/** Null while loading and on failure: the sections are extras, so the page simply goes without them. */
export function useCompanyEvents(symbol: string | undefined): CompanyEvents | null {
  const key = symbol?.toUpperCase();
  const { data } = useQuery({
    queryKey: ["company-events", key],
    queryFn: () => loadCompanyEvents(key!),
    enabled: Boolean(key),
    staleTime: STALE_MS,
    retry: 1,
  });
  return data ?? null;
}
