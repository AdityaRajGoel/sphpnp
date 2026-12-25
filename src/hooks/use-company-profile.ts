import { useQuery } from "@tanstack/react-query";
import { groupOf } from "@/lib/company-links";
import type { FilingFacts } from "@/lib/filing-facts";
import { loadCompanyProfile, type CompanyProfileData } from "@/lib/company-profile";

const STALE_MS = 60 * 60_000;

/** The company's exchange-filed facts and officers; null when none are stored. Every reader shares one request. */
export function useCompanyProfile(symbol: string, enabled = true) {
  return useQuery<CompanyProfileData | null>({
    queryKey: ["company-profile", symbol],
    queryFn: () => loadCompanyProfile(symbol),
    staleTime: STALE_MS,
    enabled: enabled && symbol !== "",
  });
}

/** On phones the company section is a row to open, so it is left out once it is known that nothing is inside. */
export function hasCompanySection(
  profile: { isPending: boolean; data?: unknown },
  facts: { governance: unknown; sustainability: unknown; relatedParties?: FilingFacts["relatedParties"] } | null,
): boolean {
  return profile.isPending || Boolean(profile.data || facts?.governance || facts?.sustainability || groupOf(facts?.relatedParties).length > 0);
}
