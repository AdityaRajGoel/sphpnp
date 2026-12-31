/** Which listed company or trust stands behind a bond, both ways. Pure; the reads are in bond-company.ts. */
import { nameKey } from "../../supabase/functions/_shared/site-index";

export type Security = { symbol: string; isin: string | null; updated_at?: string | null };
export type Sources = { securities: readonly Security[]; profiles: readonly Security[]; trusts: readonly Security[] };
export type Listing = { kind: "stock" | "trust"; symbol: string; path: string };
/** One issuer's listed names, by the plain form of the issuer's name. */
export type ListingIndex = ReadonlyMap<string, readonly Listing[]>;
type Issued = { isin: string; issuer: string };

/** The first seven characters of an Indian ISIN name the issuer, for its shares and its debt alike. */
export const issuerPrefix = (isin: string | null): string | null => (isin && /^INE[A-Z0-9]{4}/.test(isin) ? isin.slice(0, 7) : null);

const listing = (kind: Listing["kind"], symbol: string): Listing =>
  ({ kind, symbol, path: `${kind === "trust" ? "/reits" : "/stock"}/${encodeURIComponent(symbol)}` });

/** The rows of each issuer code. A renamed company keeps its ISIN under both symbols: only the row written last stays. */
function byPrefix(rows: readonly Security[]): Map<string, string[]> {
  const latest = new Map<string, Security>();
  for (const row of rows) {
    if (!row.isin) continue;
    const held = latest.get(row.isin);
    if (!held || (row.updated_at ?? "") > (held.updated_at ?? "")) latest.set(row.isin, row);
  }
  const out = new Map<string, string[]>();
  for (const { isin, symbol } of latest.values()) {
    const prefix = issuerPrefix(isin);
    if (prefix) out.set(prefix, [...(out.get(prefix) ?? []), symbol]);
  }
  return out;
}

/**
 * The listings behind each issuer name. A trust wins over the company profile BSE keeps for it; a profile only
 * fills what NSE's list lacks. One name can carry two issuer codes: where both are listed, both are given.
 */
export function issuerListings(bonds: readonly Issued[], sources: Sources): ListingIndex {
  const trusts = byPrefix(sources.trusts);
  const securities = byPrefix(sources.securities);
  const profiles = byPrefix(sources.profiles);
  const found = new Map<string, Map<string, Listing>>();
  for (const { isin, issuer } of bonds) {
    const prefix = issuerPrefix(isin);
    if (!prefix) continue;
    const trust = trusts.get(prefix);
    const listings = trust ? trust.map((s) => listing("trust", s)) : (securities.get(prefix) ?? profiles.get(prefix) ?? []).map((s) => listing("stock", s));
    const key = nameKey(issuer);
    const own = found.get(key) ?? new Map<string, Listing>();
    listings.forEach((l) => own.set(l.path, l));
    found.set(key, own);
  }
  return new Map([...found].map(([key, own]) => [key, [...own.values()].sort((a, b) => a.symbol.localeCompare(b.symbol))]));
}

export const listingsFor = (index: ListingIndex, issuer: string): readonly Listing[] => index.get(nameKey(issuer)) ?? [];

/** The bonds of one listed name that are still to be repaid, latest maturity first. */
export function bondsOf<T extends Issued & { matures_on: string | null }>(bonds: readonly T[], index: ListingIndex, symbol: string, today: string): T[] {
  return bonds
    .filter((b) => (b.matures_on === null || b.matures_on >= today) && listingsFor(index, b.issuer).some((l) => l.symbol === symbol))
    .sort((a, b) => (b.matures_on ?? "").localeCompare(a.matures_on ?? "") || a.isin.localeCompare(b.isin));
}

/** The most recently traded first; those that have not traded keep the order they came in. */
export const tradedFirst = <T extends { traded_on: string | null }>(bonds: readonly T[]): T[] =>
  [...bonds].sort((a, b) => (b.traded_on ?? "").localeCompare(a.traded_on ?? ""));

export type Rating = { isin: string; agency: string | null; rating: string; rating_date: string | null; action: string };

/** Each agency's latest filing on each bond, newest first. */
export function latestRatings(rows: readonly Rating[]): Map<string, Rating[]> {
  const out = new Map<string, Rating[]>();
  for (const row of [...rows].sort((a, b) => (b.rating_date ?? "").localeCompare(a.rating_date ?? ""))) {
    const held = out.get(row.isin) ?? [];
    if (!held.some((r) => r.agency === row.agency)) out.set(row.isin, [...held, row]);
  }
  return out;
}
