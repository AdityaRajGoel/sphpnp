// What the public IPO catalogue publishes, as distinct from what the syncs collect.
//
// GMP: SEBI press release 75/2026 (23 Nov 2026) advises registered
// intermediaries and market participants - Rajat Finance is an AP of a
// SEBI-registered broker - not to publish, display, broadcast or circulate the
// grey market premium of upcoming IPOs on any platform. Collection carries on
// (snapshots stay append-only and complete), but an issue's GMP is published
// only once it has listed, as a historical record beside its listing price.
// The database applies the same rule to the anon role
// (20261128120000_gmp_listed_only.sql), which covers the REST API, fetch-ipos
// and the MCP reader; this module covers what reads with the service role.
//
// Recommendations: the issue page's "<Name> IPO Recommendations" section
// counts brokers' Subscribe/Avoid calls. The site publishes research, not calls.

import type { IpoStatus } from "./ipo-parse.ts";
import { istDate } from "./ipo-status.ts";

/** Whether an issue's GMP may be shown: listed, and not on listing day itself, when the grey market still quotes it until the pre-open. */
export function gmpPublishable(ipo: { status: IpoStatus; listing_date: string | null }, today = istDate()): boolean {
  return ipo.status === "listed" && ipo.listing_date !== today;
}

const GMP_TEXT = /\bGMP\b|gr[ea]y[\s-]?market/i;
const RECOMMENDATIONS = /recommendation/i;

type Section = { title: string; tables: string[][][]; lines: string[] };
type Publishable = { status: IpoStatus; listing_date: string | null; details?: unknown; news?: unknown };

/**
 * A catalogue row as the public may see it. Before listing: no GMP, estimated
 * listing price or GMP history, and no GMP headline or line. Always: no
 * recommendation counts. `gmp_withheld` tells the page why a GMP is absent.
 */
export function forPublication<T extends Publishable>(ipo: T, today = istDate()): T & { gmp_withheld: boolean } {
  const withheld = !gmpPublishable(ipo, today);
  const details = ipo.details as { sections?: Section[] } | null | undefined;
  const sections = details?.sections
    ?.filter((s) => !RECOMMENDATIONS.test(s.title) && !(withheld && GMP_TEXT.test(s.title)))
    .map((s) => (withheld ? { ...s, lines: s.lines.filter((line) => !GMP_TEXT.test(line)) } : s));
  const news = ipo.news as { title: string }[] | null | undefined;
  return {
    ...ipo,
    ...(sections ? { details: { ...details, sections } } : {}),
    ...(withheld
      ? { gmp: null, est_listing_price: null, gmp_history: [], ...(Array.isArray(news) ? { news: news.filter((n) => !GMP_TEXT.test(n.title)) } : {}) }
      : {}),
    gmp_withheld: withheld,
  };
}
