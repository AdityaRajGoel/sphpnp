import { useQuery } from "@tanstack/react-query";
import { loadCompanyLinks, type CompanyLinks } from "@/lib/company-links";
import type { LinkKind } from "../../supabase/functions/_shared/filing-links";

const STALE_MS = 6 * 60 * 60_000;

/** Null while loading and on failure: the links are an extra, so the page simply goes without them. */
export function useCompanyLinks(kind: LinkKind, id: string | undefined): CompanyLinks | null {
  const key = kind === "stock" ? id?.toUpperCase() : id;
  const { data } = useQuery({
    queryKey: ["company-links", kind, key],
    queryFn: () => loadCompanyLinks(kind, key!),
    enabled: Boolean(key),
    staleTime: STALE_MS,
    retry: 1,
  });
  return data ?? null;
}
