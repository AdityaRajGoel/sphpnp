import { realSector } from "@/components/unlisted/unlisted-text";
import { currentEstimate } from "../../supabase/functions/_shared/unlisted-estimate";
import { companyKey } from "../../supabase/functions/_shared/unlisted-sources";

export { isQuoteStale, QUOTE_STALE_AFTER_DAYS } from "../../supabase/functions/_shared/unlisted-estimate";

/** One dealer's published rate, as sync-unlisted-quotes stores it in unlisted_market_quotes. */
export interface DealerQuote {
  company_name: string;
  price: number;
  fetched_at: string;
  sector: string | null;
  lot_size: number | null;
  as_of: string | null;
}

/** A company on our own unlisted list (manage-unlisted-shares), without our price. */
export interface OwnUnlistedShare {
  name: string;
  sector: string | null;
  description: string | null;
  foundedYear: string | null;
  headquarters: string | null;
  minQty: string | null;
}

export interface UnlistedCompany {
  /** URL slug: the same key the nightly sync groups dealer quotes by. */
  slug: string;
  name: string;
  sector: string | null;
  lotSize: number | null;
  /** The latest current, real price from the feeds, with the date it is for; null when none is current. */
  indicative: { price: number; asOf: string } | null;
  /** The NSE symbol once the company has listed; its page then links to the stock page. */
  listedSymbol?: string | null;
  own: OwnUnlistedShare | null;
}

const SMALL_WORDS = new Set(["of", "and", "the", "in", "for", "&"]);

/** "ORBIS FINANCIAL CORPORATION Unlisted Shares" -> "Orbis Financial Corporation". */
export function unlistedDisplayName(raw: string): string {
  const name = raw
    .replace(/&amp;/g, "&")
    .replace(/\b(unlisted|pre-?ipo)\b.*$/i, "")
    // Every trailing legal word: "Private Limited" and "Pvt Ltd" stack, and one pass left "Private".
    .replace(/(?:\s+(?:limited|ltd\.?|private|pvt\.?))+\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (!letters) return name;
  // Mixed case is the dealer's own spelling: keep it, but capitalise an all-lowercase word
  // ("Ani technologies" -> "Ani Technologies"); "boAt" and "OLA" stay as written.
  if (letters !== letters.toUpperCase()) {
    return name
      .split(" ")
      .map((word, i) => (/^[a-z]{2,}$/.test(word) && (i === 0 || !SMALL_WORDS.has(word)) ? word.charAt(0).toUpperCase() + word.slice(1) : word))
      .join(" ");
  }
  return name
    .split(" ")
    .map((word, i) => {
      const lower = word.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      if (/^[A-Z]{2,3}$/.test(word)) return word; // HDB, NSE, CSK
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * One record per company from the price feeds and our own list, for /unlisted-space/:slug.
 * Both feeds are the firm's own dealing services and are never named on the site. Spellings
 * collapse on companyKey (matchKey plus hand-checked aliases); a stale or placeholder quote keeps the company's page but is never
 * offered as the indicative price.
 */
export function groupUnlistedCompanies(
  quotes: DealerQuote[],
  own: OwnUnlistedShare[],
  now = Date.now(),
  /** Company key -> NSE symbol, for companies that have since listed. */
  listed: ReadonlyMap<string, string> = new Map(),
): UnlistedCompany[] {
  const bySlug = new Map<string, { names: string[]; all: DealerQuote[]; own: OwnUnlistedShare | null }>();
  const entry = (slug: string) => {
    const found = bySlug.get(slug) ?? { names: [], all: [], own: null };
    bySlug.set(slug, found);
    return found;
  };
  for (const q of quotes) {
    const slug = companyKey(q.company_name);
    if (!slug) continue;
    const e = entry(slug);
    e.all.push(q);
    e.names.push(unlistedDisplayName(q.company_name));
  }
  for (const share of own) {
    const slug = companyKey(share.name);
    if (slug) entry(slug).own = share;
  }
  return [...bySlug]
    .map(([slug, e]) => {
      // Mixed-case spellings read better than a dealer's capitals; the longest keeps "(OLA)"-style detail.
      const dealerName = [...e.names].sort((a, b) => Number(a === a.toUpperCase()) - Number(b === b.toUpperCase()) || b.length - a.length)[0];
      return {
        slug,
        name: e.own ? unlistedDisplayName(e.own.name) : dealerName ?? slug,
        sector: realSector(e.own?.sector) ?? realSector(e.all.find((q) => realSector(q.sector))?.sector),
        lotSize: e.all.find((q) => q.lot_size)?.lot_size ?? null,
        // A listed company trades on the exchange: no unlisted price is shown for it.
        indicative: listed.has(slug) ? null : currentEstimate(e.all, now),
        listedSymbol: listed.get(slug) ?? null,
        own: e.own,
      };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));
}
