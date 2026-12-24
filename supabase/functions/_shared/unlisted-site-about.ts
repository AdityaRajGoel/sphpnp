/**
 * What a company says it does, from its own "About us" page: a short extract, shown on the
 * unlisted company page as the company's own words with a link to the page it came from.
 *
 * Pure: no fetch, no Deno or DOM APIs.
 */
import { decodeEntities } from "./html-entities.ts";
import { capAtSentence } from "./unlisted-text-clean.ts";
import { usableParagraph } from "./unlisted-web.ts";

const ABOUT_TEXT = /^(?:about(?: us| company| the company)?|who we are|our company|the company|company profile|corporate profile|company overview|our story|about .{2,30})$/i;
const ABOUT_PATH = /\/(?:about|about-us|aboutus|about_us|who-we-are|company-profile|corporate-profile|our-company|our-story|company-overview)(?:\/|\.\w+$|$)/i;
/** An about link that is about something else on the site. */
const NOT_THE_COMPANY = /career|people|team|media|news|csr|investor|leadership|award|cookie|privacy/i;

/** "A. V. Thomas", "A.V. Thomas" and "AV Thomas" compare equal. */
const letters = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const plainText = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const host = (url: URL): string => url.hostname.replace(/^www\./, "");

/** The site's "About us" page linked from its homepage: https, same site, or null. */
export function aboutPageUrl(html: string, base: string): string | null {
  let byPath: string | null = null;
  for (const [, href, inner] of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" || host(url) !== host(new URL(base)) || NOT_THE_COMPANY.test(url.pathname) || url.pathname === "/") continue;
    if (/\.(?:pdf|jpe?g|png)$/i.test(url.pathname)) continue;
    if (ABOUT_PATH.test(url.pathname)) byPath ??= url.href;
    else if (ABOUT_TEXT.test(plainText(inner))) return url.href;
    if (byPath) return byPath;
  }
  return byPath;
}

const REPORTS = /^(?:view |our |the )?(?:annual reports?|financial (?:results|statements|reports?)|financials)\b/i;
const INVESTORS = /^(?:for )?(?:investors?(?: relations?| information| info| overview| zone| corner| centre| center)?|information (?:to|for) investors|investor'?s information|shareholders?(?:'s)? (?:information|cent(?:er|re))|investors & lenders)$/i;
/** Help for clients of a broker or registrar, not the company's own accounts. */
const NOT_ACCOUNTS = /grievance|charter|login|awareness|advisory|helpline|complaint|service|education|contact/i;

/** Same company's site: the host itself, or a subdomain of it ("investor-relations.cult.fit"). */
const sameSite = (url: URL, base: URL): boolean => host(url) === host(base) || host(url).endsWith(`.${host(base)}`) || host(base).endsWith(`.${host(url)}`);

/** The page on the company's own site with its annual reports, else its investor page: https, or null. */
export function investorPageUrl(html: string, base: string): string | null {
  let investors: string | null = null;
  for (const [, href, inner] of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = plainText(inner).replace(/[’`]/g, "'").replace(/\s*\(opens in a new tab\)$/i, "");
    const reports = REPORTS.test(text);
    if (!reports && !INVESTORS.test(text)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" || !sameSite(url, new URL(base)) || url.pathname === "/" && host(url) === host(new URL(base))) continue;
    // One year's PDF goes stale; the page listing them does not.
    if (/\.(?:pdf|jpe?g|png|zip)$/i.test(url.pathname) || NOT_ACCOUNTS.test(url.pathname)) continue;
    if (reports) return url.href;
    investors ??= url.href;
  }
  return investors;
}

/** Parts of a page that repeat on every page or hold no prose. */
const CHROME = /<(script|style|nav|footer|header|noscript|form|aside|template|svg)\b[\s\S]*?<\/\1>/gi;
/** A sentence that states a fact about the business rather than a hope or a slogan. */
const DESCRIBES = /\b(?:(?:is|are|was) (?:a|an|one|the|among|amongst|india|engaged|driven|registered|promoted|the)|founded|established|incorporated|set up|formerly|headquartered|based in|manufactur\w*|provid(?:es|er|ing)|offers?|operat(?:es|ing|or)|engaged in|speciali[sz]\w*|subsidiary|joint venture|business(?:es)? (?:of|include)|products? (?:include|range))\b/i;
const FIRST_PERSON = /\b(?:we|our|us)\b/i;
/** Legal notes, reviews and mission statements say nothing about the business. */
const NOT_ABOUT = /\b(?:disclaimer|terms (?:and|&) conditions|privacy policy|read more|click here|testimonial|subject to|market risks|grievance|toll[- ]free|call us|contact us|subscribe|copyright|all rights reserved|our (?:vision|mission)|we (?:believe|envision|aspire|strive)|core values|dream|passion)\b/i;
/** Staff biographies, questions answered for customers, and dated news items on an about page. */
const NOT_THE_FIRM = /\b(?:(?:mr|mrs|ms|dr)\.? [A-Z]|he|she|his|her|I|you|your)\b|chartered accountant|^(?:vision|mission)\b|^(?:january|february|march|april|may|june|july|august|september|october|november|december) \d/i;

const MIN_CHARS = 100;
const MAX_PARAGRAPHS = 3;
const MAX_PARAGRAPH_CHARS = 520;
const MAX_TOTAL_CHARS = 1100;

/**
 * Up to three paragraphs that say what the company is and does, in page order: each names the
 * company (or speaks as "we") and states a fact. Empty when the page has none.
 */
export function siteAbout(html: string, names: readonly string[]): string[] {
  const words = names.map(letters);
  const seen = new Set<string>();
  const picked: string[] = [];
  let total = 0;
  for (const [, inner] of html.replace(CHROME, " ").matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plainText(inner);
    if (text.length < MIN_CHARS || !/[.!]["'”’]?$/.test(text) || seen.has(text) || NOT_ABOUT.test(text) || NOT_THE_FIRM.test(text) || !DESCRIBES.test(text) || !usableParagraph(text)) continue;
    seen.add(text);
    const named = words.some((w) => letters(text).includes(w));
    // The first extract must name the company; "we" alone could be anyone.
    if (!named && (picked.length === 0 || !FIRST_PERSON.test(text))) continue;
    const kept = capAtSentence(text, MAX_PARAGRAPH_CHARS);
    if (!kept || total + kept.length > MAX_TOTAL_CHARS) break;
    picked.push(kept);
    total += kept.length;
    if (picked.length === MAX_PARAGRAPHS) break;
  }
  return picked;
}
