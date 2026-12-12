// What the public IPO catalogue publishes, as distinct from what the syncs collect.
//
// GMP: published for every issue, upcoming to listed, in the record's own
// fields (gmp, est_listing_price, gmp_history), which the site shows beside a
// warning: unofficial, unregulated, not from NSE/BSE or the issuer, and not
// advice (SEBI press release 75/2026 of 23 Nov 2026 cautions investors against
// relying on it). From 28 Nov to 11 Dec 2026 it was withheld before listing
// (20261128120000_gmp_listed_only.sql); 20261211120000_gmp_public_with_warning.sql
// reopened it.
//
// Stripped from the issue page's free text: GMP lines and sections, and GMP
// headlines, since those would print a figure with no warning beside it.
//
// Recommendations: the issue page's "<Name> IPO Recommendations" section
// counts brokers' Subscribe/Avoid calls. The site publishes research, not calls.

const GMP_TEXT = /\bGMP\b|gr[ea]y[\s-]?market/i;
const RECOMMENDATIONS = /recommendation/i;

type Section = { title: string; tables: string[][][]; lines: string[] };
type Publishable = { details?: unknown; news?: unknown };

/**
 * A catalogue row as the public may see it: no broker recommendation counts,
 * and no GMP line, section or headline in the issue page's text. The GMP
 * fields themselves are untouched.
 */
export function forPublication<T extends Publishable>(ipo: T): T {
  const details = ipo.details as { sections?: Section[] } | null | undefined;
  const sections = details?.sections
    ?.filter((s) => !RECOMMENDATIONS.test(s.title) && !GMP_TEXT.test(s.title))
    .map((s) => ({ ...s, lines: s.lines.filter((line) => !GMP_TEXT.test(line)) }));
  const news = ipo.news as { title: string }[] | null | undefined;
  return {
    ...ipo,
    ...(sections ? { details: { ...details, sections } } : {}),
    ...(Array.isArray(news) ? { news: news.filter((n) => !GMP_TEXT.test(n.title)) } : {}),
  };
}
