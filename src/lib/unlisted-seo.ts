import { firstInWindow, istDay, levelNum } from "@/lib/seo-title";
import type { UnlistedCompany } from "@/lib/unlisted";

/**
 * Titles and descriptions for /unlisted-space/:slug, in the words people search with:
 * "zepto unlisted share price" has about 5,400 searches a month in India and "msei share
 * price" 60,500, while the old titles said "Unlisted Shares: Price, Financials & How to Buy"
 * and ran past the 60 characters a result shows on 33 of 48 pages.
 */
const MAX_TITLE = 60;

/** Names searched far more than the legal one the price lists carry. */
const SEARCH_NAMES: Readonly<Record<string, string>> = {
  "metropolitan-exchange": "MSEI",
  "chennai-super-kings-cricket": "CSK",
  "cochin-international-airport": "Cochin International Airport",
  "national-commodity-derivatives-exchange": "NCDEX",
  "parag-parikh-financial-advisory-services": "PPFAS",
  "hindustan-power-exchange": "Hindustan Power Exchange (HPX)",
  "sbi-fund-management": "SBI Funds Management",
  "care-health-insurance": "Care Health Insurance",
  "ani-technologies": "Ola (ANI Technologies)",
  "bira91": "Bira 91",
  "boat": "boAt",
  "pharmeasy": "PharmEasy",
  "aitmc-ventures": "AITMC Ventures (AVPL)",
};

type Named = Pick<UnlistedCompany, "slug" | "name">;
type Described = Named & Pick<UnlistedCompany, "lotSize" | "indicative">;

/** "Greenzo Energy India Limited (GEIL)" -> "Greenzo Energy India (GEIL)"; a "(Formerly ...)" note goes. */
export function unlistedSearchName(c: Named): string {
  return SEARCH_NAMES[c.slug] ?? c.name
    .replace(/\s*\((?:formerly|earlier|holdings)[^)]*\)/i, "")
    .replace(/\s+(?:private|pvt\.?|limited|ltd\.?)(?=\s|$)/gi, "")
    .trim();
}

export function unlistedPageTitle(c: Named): string {
  const name = unlistedSearchName(c);
  const bare = name.replace(/\s*\([^)]*\)/, "");
  const fits = [name, bare].flatMap((n) => [
    `${n} Unlisted Share Price, Lot Size & Financials`,
    `${n} Unlisted Share Price & Financials`,
    `${n} Unlisted Share Price`,
  ]).find((t) => t.length <= MAX_TITLE);
  return fits ?? `${bare} Share Price`;
}

export function unlistedMetaDescription(c: Described): string {
  const name = unlistedSearchName(c);
  const day = istDay(c.indicative?.asOf);
  const price = c.indicative ? `estimated market price ₹${levelNum(c.indicative.price)}${day ? ` on ${day}` : ""}` : "estimated market price";
  const lot = c.lotSize ? `lot of ${levelNum(c.lotSize)} shares` : "lot size";
  const head = `${name} unlisted share price: ${price}, ${lot}`;
  const candidates = [
    `${head}, financials, shareholders, company news, tax and risks. Information only.`,
    `${head}, financials, shareholders, tax and risks. Information only.`,
    `${head}, financials, shareholders and risks.`,
    `${head}, financials and risks.`,
  ];
  return firstInWindow(candidates) ?? candidates[candidates.length - 1];
}
