// Per-IPO and per-stock news from Google News' RSS search (news.google.com/rss/search).
//
// Free and keyless. The IPO detail page used to filter the general market-news
// feed for words from the company's name, which found nothing for most issues;
// a search for the company's name as a phrase finds the coverage that exists -
// subscription updates, reviews, listing reports. GMP headlines (SEBI advisory, 16 Dec 2026) and buy or sell calls (headline-advice.ts) are left out.
//
// Pure: no fetch, no Deno APIs.

import { isAdviceHeadline } from "./headline-advice.ts";
import { mentionsGmp } from "./ipo-publication.ts";

/** A character from an entity's code point; nothing for a code point no character has (String.fromCodePoint would throw). */
const codePoint = (n: number): string => (Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

export type NewsItem = { title: string; source: string; url: string; published_at: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };

const decode = (value: string): string =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x?[0-9a-f]+|[a-z]+\d*);/gi, (whole, name: string) => {
      if (/^#x/i.test(name)) return codePoint(parseInt(name.slice(2), 16));
      if (/^#\d+$/.test(name) && !ENTITIES[name]) return codePoint(Number(name.slice(1)));
      return ENTITIES[name.toLowerCase()] ?? whole;
    })
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const tag = (item: string, name: string): string => decode(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(item)?.[1] ?? "");

/** The catalogue name without its parenthetical: "National Stock Exchange of India (NSE )" -> the name alone. */
const plainName = (name: string) => name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();

/** The search: the company's name as a phrase, with IPO, from the last 60 days. */
export function ipoNewsQuery(name: string): string {
  return `"${plainName(name)}" IPO when:60d`;
}

/**
 * Pages Google News lists that are not stories. A site's topic page carries the search term
 * as its whole title, in lowercase ("chennai super kings - Cricbuzz"). Unlisted-share dealers
 * publish price and listing pages for every company ("... Latest Shareholding & Valuation",
 * "... Unlisted Share Price Today"): those are another seller's catalogue, never shown here.
 */
const DEALER_PAGE = /\b(latest shareholding|unlisted shares? price|pre-?ipo shares? price|buy .{0,60}\b(unlisted|pre-?ipo) shares?|(unlisted|pre-?ipo) shares? (of|price|today)|share price today.{0,20}unlisted)\b/i;
const DEALER_SOURCE = /\b(unlisted\w*|pre-?ipo|planify|precize|sharescart|share ?scart|incred ?money|altius|wwipl)\b/i;
const isTopicPage = (title: string) => title === title.toLowerCase();

/** Every story in the RSS, as published: headline without its " - Publisher" suffix. */
export function rssItems(xml: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const source = tag(item, "source");
    const rawTitle = tag(item, "title");
    const title = source && rawTitle.endsWith(` - ${source}`) ? rawTitle.slice(0, -(source.length + 3)).trim() : rawTitle;
    const url = tag(item, "link");
    const published = Date.parse(tag(item, "pubDate"));
    if (!title || !/^https:\/\//.test(url) || Number.isNaN(published)) continue;
    // Stories published by the sites our IPO data is collected from are not shown.
    if (/chittorgarh|ipo ?watch|investorgain/i.test(source)) continue;
    if (mentionsGmp(title) || isAdviceHeadline(title)) continue;
    if (isTopicPage(title) || DEALER_PAGE.test(title) || DEALER_SOURCE.test(source)) continue;
    // Some small publishers send their address as their name.
    items.push({ title, source: source.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/$/, ""), url, published_at: new Date(published).toISOString() });
  }
  return items;
}

const newestFirst = (items: NewsItem[], limit: number) =>
  [...items].sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, limit);

/**
 * Stories from the RSS, newest first, only those whose headline names the
 * company - the search is a phrase match, but Google also returns loosely
 * related pieces, and a story about some other issue is noise on this page.
 */
export function parseGoogleNewsRss(xml: string, companyName: string, limit = 8): NewsItem[] {
  // The first word of the name is distinctive enough ("Rentomojo", "Jindal") and
  // survives the abbreviations headlines use for long names.
  const key = plainName(companyName).split(" ")[0]?.toLowerCase() ?? "";
  if (!key) return [];
  return newestFirst(rssItems(xml).filter((i) => i.title.toLowerCase().includes(key)), limit);
}

/** A listed company's name as headlines write it: no legal suffix, no parenthetical. */
export const stockName = (name: string) => plainName(name).replace(/\s+(limited|ltd\.?)$/i, "").trim();

/** The search for a listed stock: its name as a phrase, about its shares or results, from the last fortnight. */
export function stockNewsQuery(name: string): string {
  return `"${stockName(name)}" (share OR shares OR stock OR results) when:14d`;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (value: string) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(value.toLowerCase())}([^a-z0-9]|$)`);

/**
 * Titles of standing quote and data pages, which Google News lists beside the news:
 * "Infosys Ltd. Stock Price Live NSE/BSE", "Market Cap – NSE:AJPACK". On 25 Dec 2026
 * they were one in eight of the stored headlines, and nearly all of a small stock's.
 */
const QUOTE_PAGE = [
  /^[^:,]*\b(share|stock) price$/i,
  /\b(share|stock) price\b\W*\blive\b/i,
  /\bshare price today\b.*\b(nse|bse)\b/i,
  /\b(share|stock) price, (stock price|news|fundamentals)\b/i,
  /\bstock price (prediction|forecast)\b/i,
  /[–-]\s*[A-Z]{3,6}:[A-Z0-9&_.-]+$/,
  /\/INR\b/,
  /\blive price quote\b/i,
  /\bcompany information$/i,
  /\bstock pdf\b/i,
  /\bresults \d{4} - find\b/i,
  /\bmarket cap [–-] [A-Z]+:/i,
];
export const isQuotePage = (title: string): boolean => QUOTE_PAGE.some((pattern) => pattern.test(title.trim()));

/** Another company under the same letters: "NCC Group (LSE:NCC)", "Astral Resources (ASX:AAR)". */
const FOREIGN_TICKER = /\b(?:LSE|LON|AIM|ASX|NYSE|NASDAQ|XETR|XETRA|FRA|STU|DUS|TSXV?|CVE|JSE|HKEX|SGX|PSX|UPCOM|EPA|AMS)\s?:\s?[A-Z0-9]+\b/;

/**
 * One-word names that are also people's names, ordinary words or initials others use. On 25 Dec
 * 2026 Arvind's page listed Arvind Kejriwal and IBM's Arvind Krishna, CESC's listed Cesc Fabregas,
 * and Skipper's a cricket captain. Checked by eye against all 255 one-word names on NSE.
 */
const SHARED_NAMES = new Set([
  "acc", "amal", "archies", "arvind", "astral", "atul", "bsl", "cesc", "cupid", "ems", "epl", "eternal", "ethos", "fdc", "gfl", "gtl", "hgs", "iti",
  "kaya", "kcp", "khaitan", "ksb", "kse", "linc", "marsons", "mazda", "midwest", "mps", "mrf", "nava", "ncc", "nile", "pds", "premier", "raymond",
  "rec", "redington", "rites", "sagility", "sangam", "sis", "skipper", "sobha", "sonam", "srf", "suraj", "symphony", "take", "tarc", "til", "trent",
  "trf", "trident", "vipul", "yogi",
]);
/** What follows a company's name in a story about the company. */
const COMPANY_WORDS = String.raw`(?:ltd|limited|shares?|stocks?|q[1-4]\w*|h[12]\w*|fy\s?\d+|board|agm|promoters?|co-promoter|management|ceo|cfo|cmd|chairman|net|profit|revenue|results?|earnings|dividend|bonus|buyback|order|to|and|signs?|wins?|bags?|gets?|secures?|announces?|plans?|withdraws?|appoints?|declares?|approves?|clears?|acquires?|sells?|buys?|launch(?:es)?|reports?|posts?|completes?|raises?|allots?|gains?|rises?|rall(?:y|ies)|falls?|slips?|slides?|jumps?|surges?|soars?|drops?|declines?|tumbles?|hits?|among|vs|expects?|targets?|commissions?|starts?|sets?|incorporates?|receives?|revises?)`;

/** For a shared name: the story must treat it as a listed company, not merely contain the word. */
function readsAsCompany(title: string, name: string, symbol: string): boolean {
  const own = escapeRegExp(name);
  return new RegExp(`(?:^|[^a-z0-9])${own}(?:['’]s)?(?:\\s*\\([^)]*\\))?\\s+${COMPANY_WORDS}(?:[^a-z0-9]|$)`, "i").test(title)
    || new RegExp(`\\b(?:NSE|NSEI|BSE):\\s?${escapeRegExp(symbol)}\\b`, "i").test(title);
}

/**
 * Stories about one listed stock, newest first, with duplicates of the same
 * headline dropped. A headline must name the company in full or carry its
 * ticker as a word: the first word alone is not enough for a stock - "Tata"
 * or "Bajaj" heads a dozen listed companies. `siblings` are the listed companies whose
 * names begin with this one's: "Arvind SmartSpaces adds a project" is not Arvind's news.
 */
export function parseStockNewsRss(xml: string, companyName: string, symbol: string, siblings: readonly string[] = [], limit = 10): NewsItem[] {
  const name = stockName(companyName).toLowerCase();
  if (!name) return [];
  const matchers = [wholeWord(name), wholeWord(symbol)];
  // Headlines shorten a sister's name: "Vedanta Aluminium" for Vedanta Aluminium Metal Limited.
  const longer = [...new Set(siblings.map((s) => stockName(s).toLowerCase()).filter((s) => s.startsWith(`${name} `))
    .map((s) => `${name} ${s.slice(name.length + 1).split(" ")[0]}`))];
  const ownWords = (title: string) => longer.reduce((text, sibling) => text.replaceAll(sibling, " "), title);
  const seen = new Set<string>();
  const items = rssItems(xml).filter((i) => {
    const title = i.title.toLowerCase();
    const own = ownWords(title);
    if (!matchers.some((m) => m.test(own)) || isQuotePage(i.title) || FOREIGN_TICKER.test(i.title)) return false;
    if (SHARED_NAMES.has(name) && !readsAsCompany(own, name, symbol)) return false;
    const key = title.replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return newestFirst(items, limit);
}
