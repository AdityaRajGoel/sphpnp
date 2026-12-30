/** How search and AI crawlers name themselves: "Googlebot/2.1", "ShapBot/0.1.0", "meta-webindexer/1.1", "Baiduspider". */
const CRAWLER = /bot\/|crawl|spider|indexer/i;

/**
 * Whether this is a crawler that runs the page's scripts. Every page it opens is a
 * first visit in a fresh browser, so work meant to pay off on later visits - the
 * offline cache, a news refresh - is repeated on each page: ShapBot fetched
 * 1.07 million files for 3,264 pages on 25 Dec 2026.
 */
export const isCrawler = (userAgent: string | undefined = typeof navigator === "undefined" ? undefined : navigator.userAgent): boolean =>
  userAgent !== undefined && CRAWLER.test(userAgent);
