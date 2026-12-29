/** The site-wide search: names from the site_index table, pages from the shared list, grouped for the search box. */
import { supabase } from "@/integrations/supabase/client";
import { lookupKey, nameKey, type SiteKind } from "../../supabase/functions/_shared/site-index";
import { findPages, SITE_PAGES, type SitePage } from "../../supabase/functions/_shared/site-pages";

export type SearchHit = { kind: SiteKind; code: string; name: string; detail: string | null; path: string; fit: number; size: number | null };
export type SearchItem = { id: string; title: string; note: string; path: string };
export type SearchGroup = { heading: string; items: SearchItem[] };

const PER_KIND = 6;
const PAGES_SHOWN = 5;
/** The shortest text looked up: one letter fits too much to be of use. */
export const MIN_TYPED = 2;

const HEADINGS: Record<SiteKind, string> = {
  stock: "Companies in India", foreign: "Companies abroad", fund: "Mutual funds", fund_category: "Mutual funds", etf: "ETFs", index: "Indices",
  market: "World markets", ipo: "IPOs", unlisted: "Unlisted companies", gold_bond: "Gold bonds", pension: "Pension funds", trust: "REITs and InvITs", director: "Directors", bond: "Company bonds",
};
const PAGES_HEADING = "Pages and tools";
/** Order of the groups that fit equally well. */
const ORDER = [...new Set(Object.values(HEADINGS))];

const POPULAR = ["/market-pulse", "/screener", "/mutual-funds", "/ipo", "/bonds", "/etfs", "/global-markets", "/calculators"];
const pageItem = (p: SitePage): SearchItem => ({ id: `page:${p.path}`, title: p.title, note: p.about, path: p.path });
/** Shown before anything is typed. */
export const popularPages = (): SearchGroup => ({ heading: "Popular", items: POPULAR.flatMap((path) => SITE_PAGES.filter((p) => p.path === path)).map(pageItem) });

/** What fits, in groups: the group with the best fit first, the site's pages ahead of names that only partly fit. */
export function groupHits(hits: readonly SearchHit[], typed: string): SearchGroup[] {
  const groups = ORDER.map((heading) => {
    const own = hits.filter((h) => HEADINGS[h.kind] === heading);
    return { heading, fit: Math.min(...own.map((h) => h.fit)), items: own.map((h) => ({ id: `${h.kind}:${h.code}`, title: h.name, note: h.detail ?? "", path: h.path })) };
  }).filter((g) => g.items.length > 0);
  const pages = findPages(typed, PAGES_SHOWN).map(pageItem);
  const exactPage = pages.length > 0 && SITE_PAGES.some((p) => p.path === pages[0].path && [p.title, ...p.words].some((w) => nameKey(w) === nameKey(typed)));
  const all = pages.length > 0 ? [...groups, { heading: PAGES_HEADING, fit: exactPage ? 0.5 : 1.5, items: pages }] : groups;
  return all.sort((a, b) => a.fit - b.fit).map(({ heading, items }) => ({ heading, items }));
}

async function findNames(query: string): Promise<SearchHit[]> {
  const { data, error } = await supabase.rpc("search_site" as never, { p_query: query, p_per_kind: PER_KIND } as never);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SearchHit[];
}

/** Words people add after a name to say what they want to see: "ntpc results", "sbi share price". */
const TOPIC = /(?:^| )(?:results?|share|shares|stock|stocks|price|prices|news|dividends?|bonus|split|chart|graph|history|financials|quarterly|annual|report|balance sheet|pe|pe ratio|eps|market cap|today|live|nse|bse|q[1-4]|fy ?\d\d|20\d\d)$/;
function withoutTopic(query: string): string {
  const shorter = query.replace(TOPIC, "");
  return shorter === query ? query : withoutTopic(shorter);
}

/** Names that fit what is typed, or that fit it without the topic after the name. */
export async function searchNames(typed: string): Promise<SearchHit[]> {
  const query = nameKey(typed);
  if (query.length < MIN_TYPED) return [];
  const found = await namesFor(query);
  const name = withoutTopic(query);
  return found.length > 0 || name === query || name.length < MIN_TYPED ? found : namesFor(name);
}

/** A nickname ("sbi", "google") also brings the company it stands for, first. */
async function namesFor(query: string): Promise<SearchHit[]> {
  const meant = lookupKey(query);
  if (meant === query) return findNames(query);
  const [nick, plain] = await Promise.all([findNames(meant), findNames(query)]);
  const exact = nick.filter((h) => h.fit === 0);
  const taken = new Set(exact.map((h) => `${h.kind}:${h.code}`));
  return [...exact, ...plain.filter((h) => !taken.has(`${h.kind}:${h.code}`))];
}

type Listing = { symbol: string; name: string; yahoo?: string };
/** Shares only listed on BSE, which the index does not hold. Asked of the exchange search when nothing else fits. */
export async function searchExchanges(typed: string): Promise<SearchItem[]> {
  const { data, error } = await supabase.functions.invoke("fetch-screener-data", { body: { query: typed } });
  if (error || !data?.success) return [];
  return ((data.results ?? []) as Listing[]).slice(0, PER_KIND).map((r) => {
    const code = r.yahoo?.endsWith(".BO") ? r.yahoo : r.symbol;
    return { id: `listing:${code}`, title: r.name || r.symbol, note: `${r.symbol} · ${code.endsWith(".BO") ? "BSE" : "NSE"}`, path: `/stock/${encodeURIComponent(code)}` };
  });
}
