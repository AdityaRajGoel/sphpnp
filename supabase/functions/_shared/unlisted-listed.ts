import { companyKey } from "./unlisted-sources.ts";

export interface ListedSecurity { symbol: string; name: string; isin: string | null }
export interface ListedMatch { match_key: string; symbol: string; matched_by: "isin" | "name" }

/** A key that ignores a plural: price lists wrote "SBI Fund Management" and "ESDS Software Solutions" for listed companies named the other way (Dec 2026). */
const singular = (key: string): string => key.split("-").map((w) => (w.length > 3 ? w.replace(/s$/, "") : w)).join("-");

/**
 * Which unlisted companies already trade on NSE. ISIN first: the same equity keeps its
 * ISIN when it lists. Name second, only when exactly one listed security has that
 * company key, so two listed companies with one short name never pick one at random.
 */
export function findListed(
  companies: ReadonlyArray<{ key: string; isin: string | null }>,
  securities: readonly ListedSecurity[],
): ListedMatch[] {
  const byIsin = new Map<string, string>();
  const byName = new Map<string, string[]>();
  for (const s of securities) {
    if (s.isin) byIsin.set(s.isin, s.symbol);
    const key = singular(companyKey(s.name));
    if (key) byName.set(key, [...(byName.get(key) ?? []), s.symbol]);
  }
  const matches: ListedMatch[] = [];
  for (const c of companies) {
    const isinSymbol = c.isin ? byIsin.get(c.isin) : undefined;
    const named = byName.get(singular(c.key));
    if (isinSymbol) matches.push({ match_key: c.key, symbol: isinSymbol, matched_by: "isin" });
    else if (named?.length === 1) matches.push({ match_key: c.key, symbol: named[0], matched_by: "name" });
  }
  return matches;
}
