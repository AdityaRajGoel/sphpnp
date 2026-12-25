// What the public IPO catalogue publishes, as distinct from what is stored.
//
// GMP: SEBI's advisory of 16 Dec 2026 (HO/49/14/17(50)2026-CFD-POD1/I/28018/2026),
// sent to every NSE member on 23 Dec 2026, tells registered intermediaries and
// the agents acting for them not to publish grey market premium "and any related
// information". Rajat Finance is an Authorised Person of a stockbroker. So no GMP,
// GMP-implied price or GMP history goes out for any issue, listed or not.
// Collection stopped on 24 Dec 2026 (sync-ipos), and the database lets only the
// service role read what was stored before (20261224120000_gmp_withdrawn.sql).
//
// Free text: GMP lines, sections and headlines are dropped for every issue, since
// they would print a figure from another site with no context beside it.
//
// Recommendations: the issue page's "<Name> IPO Recommendations" section
// counts brokers' Subscribe/Avoid calls. The site publishes research, not calls.

import { isAdviceHeadline } from "./headline-advice.ts";

const GMP_TEXT = /\bGMP\b|\bgr[ea]y[\s-]?market\b/i;
// The other GMP, good manufacturing practice: "a WHO-GMP certified plant" on a drug maker's page, "EU GMP certificate" in the news.
const MANUFACTURING_GMP =
  /\b(?:WHO|EU|UK|US|USFDA|PIC\/?S|current)[\s-]*GMPs?\b|\bgood manufacturing practices?\b\s*\(?\s*(?:GMP\b)?|\bGMP[\s-]+(?:certif\w*|complian\w*|inspect\w*|audit\w*|accredit\w*|guidelines?|standards?|norms|facilit\w*|plants?)\b/gi;
const RECOMMENDATIONS = /recommendation/i;

/** Whether a headline or line talks about grey market premium, as opposed to good manufacturing practice. */
export const mentionsGmp = (text: string): boolean => GMP_TEXT.test(text.replace(MANUFACTURING_GMP, " "));

type Section = { title: string; tables: string[][][]; lines: string[] };
/** An issue page's sections without broker recommendation counts or anything about GMP; also applied when the page is read, so neither is stored. */
export function publishableSections(sections: Section[]): Section[] {
  return sections
    .filter((s) => !RECOMMENDATIONS.test(s.title) && !mentionsGmp(s.title))
    .map((s) => ({ ...s, lines: s.lines.filter((line) => !mentionsGmp(line)) }));
}

type Publishable = { details?: unknown; news?: unknown };
/** Kept in the response, always empty: a page loaded before 24 Dec 2026 still reads them, and fails without the list. */
const NO_GMP = { gmp: null, est_listing_price: null, gmp_history: [] as never[] };

/**
 * A catalogue row as the public may see it: no GMP figure, no GMP line, section or
 * headline in third-party text, and no broker recommendation counts.
 */
export function forPublication<T extends Publishable>(ipo: T): T & typeof NO_GMP {
  const details = ipo.details as { sections?: Section[] } | null | undefined;
  const sections = details?.sections ? publishableSections(details.sections) : undefined;
  const news = ipo.news as { title: string }[] | null | undefined;
  return {
    ...ipo,
    ...(sections ? { details: { ...details, sections } } : {}),
    ...(Array.isArray(news) ? { news: news.filter((n) => !mentionsGmp(n.title) && !isAdviceHeadline(n.title)) } : {}),
    ...NO_GMP,
  };
}
