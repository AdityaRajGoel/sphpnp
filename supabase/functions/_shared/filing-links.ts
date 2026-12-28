/**
 * Which other companies on this site a related-party filing names: the listed ones, for "business
 * with other listed companies" on both stock pages, and the unlisted ones, whose own pages have
 * few filings of their own. Pure, so the nightly job and the tests share it.
 */
import type { RelatedPartyDeal } from "./filing-related-parties.ts";
import { companyKey } from "./unlisted-sources.ts";

export type LinkKind = "stock" | "unlisted";
export type LinkedDeal = { type: string; amount: number };
export interface RelatedPartyLink {
  /** NSE symbol of the company that filed. */
  filer: string;
  filer_name: string;
  target_kind: LinkKind;
  /** NSE symbol, or the slug of an unlisted company's page. */
  target: string;
  target_name: string;
  relationship: string | null;
  /** Largest first; one entry per kind of deal. */
  deals: LinkedDeal[];
  /** True when none of the deals was the filer's own: a subsidiary of it made them. */
  by_subsidiary: boolean;
  period_end: string;
  source_url: string | null;
}
export interface DealFiling { symbol: string; period_end: string; source_url: string | null; transactions: readonly RelatedPartyDeal[] }
export interface NamedCompany { key: string; name: string }

const MAX_DEALS = 5;
/** "M/s. Tata Steel Ltd." and "Tata Steel Limited (formerly TISCO)" are one company. */
export const partyKey = (name: string): string => companyKey(name.replace(/^\s*(?:m\/s\.?|messrs\.?)\s*/i, "").replace(/\./g, " "));

/** Company key -> company, leaving out keys two companies share: a wrong link is worse than none. */
export function companyIndex(companies: readonly NamedCompany[]): Map<string, NamedCompany> {
  const index = new Map<string, NamedCompany>();
  const shared = new Set<string>();
  for (const company of companies) {
    const key = partyKey(company.name);
    if (!key) continue;
    if (index.has(key) && index.get(key)!.key !== company.key) shared.add(key);
    index.set(key, company);
  }
  for (const key of shared) index.delete(key);
  return index;
}

const byType = (deals: readonly RelatedPartyDeal[]): LinkedDeal[] => {
  const totals = new Map<string, number>();
  for (const d of deals) totals.set(d.type, (totals.get(d.type) ?? 0) + Math.abs(d.amount));
  return [...totals].map(([type, amount]) => ({ type, amount })).sort((a, b) => b.amount - a.amount).slice(0, MAX_DEALS);
};

export function relatedPartyLinks(
  filings: readonly DealFiling[],
  stocks: readonly NamedCompany[],
  unlisted: readonly NamedCompany[],
): RelatedPartyLink[] {
  const stockIndex = companyIndex(stocks);
  const unlistedIndex = new Map(unlisted.map((c) => [c.key, c]));
  const names = new Map(stocks.map((s) => [s.key, s.name]));
  return filings.flatMap((filing) => {
    const groups = new Map<string, { kind: LinkKind; company: NamedCompany; deals: RelatedPartyDeal[] }>();
    for (const deal of filing.transactions) {
      const key = partyKey(deal.party);
      const stock = stockIndex.get(key);
      const company = stock ?? unlistedIndex.get(key);
      if (!company || (stock && stock.key === filing.symbol)) continue;
      const kind: LinkKind = stock ? "stock" : "unlisted";
      const id = `${kind}|${company.key}`;
      groups.set(id, { kind, company, deals: [...(groups.get(id)?.deals ?? []), deal] });
    }
    return [...groups.values()].map(({ kind, company, deals }): RelatedPartyLink => {
      const own = deals.filter((d) => d.entity === null);
      const used = own.length > 0 ? own : deals;
      return {
        filer: filing.symbol, filer_name: names.get(filing.symbol) ?? filing.symbol,
        target_kind: kind, target: company.key, target_name: company.name,
        relationship: used.find((d) => d.relationship)?.relationship ?? null,
        deals: byType(used), by_subsidiary: own.length === 0,
        period_end: filing.period_end, source_url: filing.source_url,
      };
    });
  });
}
