/**
 * An unlisted company's own filings with NSE and BSE. A company with listed bonds must disclose
 * its results, ratings, board decisions and court orders there, though its shares do not trade.
 * They join the news timeline (unlisted_company_news). Pure: no fetch, no Deno APIs.
 */
import { bseTimestamp } from "./bse.ts";
import { nseTimestamp } from "./nse-disclosures.ts";
import { namesPrivateSource } from "./private-sources.ts";
import { classifyHeadline, titleKey, type CompanyStory, type NewsTopic } from "./unlisted-news.ts";
import { companyKey } from "./unlisted-sources.ts";

export type FiledStory = CompanyStory & { match_key: string };

/** Interest payments, record dates, trustee and security-cover reports: filed by the dozen, news of nothing. */
const ROUTINE = /record date|redemption|payment of interest|interest\/principal|certificate of interest|trading window|newspaper|news paper|utili[sz]ation of issue|deviation|security cover|asset cover|asset\/liability|debenture trustee|half yearly report|large corporate|centrali[sz]ed database|chapter (?:viii|xiv)|unmodified opinion|secretarial compliance|corporate governance report|grievance|statement of (?:privately|debt)|privately placed|(?:under|as per) regulation (?:6|7|13|23|27|50|57|82)\b|board comments on fine|commercial papers?\b|registrar and share transfer agent|scrutini[sz]er|disclosure under reg\b|half yearly statement|regulation (?:8 ?\(2\)|52 ?\([4-7]\))(?!.*financial results)|securities pledged|^compliance (?:under|for)\b/i;
/** The filing says only which rule it was made under. */
const BARE = /^(?:disclosure under regulation 51.{0,60}|updates?|others?|announcement|general|credit rating|press release|issue of securities.{0,20}|compliances?-.*|intimation|disclosure)\.?$/i;
const RESULTS = /financial results?|finan\w* results?/i;

const FIXED: ReadonlyArray<readonly [RegExp, NewsTopic]> = [
  [RESULTS, "results"],
  [/annual report/i, "results"],
  [/credit rating|rating (?:upgrade|downgrade|reaffirm)/i, "rating"],
  [/nclt|law tribunal|default in (?:interest|principal)/i, "legal"],
  [/merger|amalgamation|allotment of|debt finance|issue of securities|issuance of/i, "deal"],
  [/appointment|resignation|cessation|change in director/i, "people"],
];
const topicOf = (text: string): NewsTopic => {
  const fixed = FIXED.find(([pattern]) => pattern.test(text))?.[1];
  if (fixed) return fixed;
  const found = classifyHeadline(text);
  return found === "other" ? "business" : found;
};

const MAX_TITLE = 220;

/** The filing's own words, without the covering-letter phrases, director numbers or markup. */
export function filingTitle(raw: string): string {
  const text = raw
    .replace(/<[^>]*>/g, " ").replace(/''/g, "'").replace(/&amp;/g, "&").replace(/\uFFFD+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^.*?\bhas informed the exchanges? (?:regarding|about|that)\s*[-:]?\s*(?:the )?/i, "")
    .replace(/^(?:press release\s*-\s*)?(?:please find (?:the )?(?:enclosed |attached )?)/i, "")
    .replace(/^(?:we hereby )?(?:intimate the exchanges? )?(?:the )?(?:enclosed )?(?:an )?intimation (?:with (?:reference|regards?) to|regarding|of|related to)\s*(?:the )?/i, "")
    .replace(/^disclosure under regulation 51[^-]{0,45}-\s*/i, "")
    .replace(/^[A-Z]{2,6}_/, "").replace(/^intimation regarding\s*(?:the )?/i, "")
    .replace(/\s*[([]?\s*DIN\s*[:.-]*\s*\d{7,8}\s*[)\]]?/gi, "")
    .replace(/\bHon'?ble\s+/gi, "")
    .replace(/(financial results) updates of the company/i, "$1")
    .replace(/[\s.,;-]+$/, "").trim();
  const title = text.length > MAX_TITLE ? `${text.slice(0, text.lastIndexOf(" ", MAX_TITLE))}…` : text;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

interface Filing { slug: string; exchange: "NSE" | "BSE"; heading: string; text: string; url: string; at: string }

function story(f: Filing): FiledStory | null {
  if (ROUTINE.test(f.heading) || ROUTINE.test(f.text)) return null;
  const title = [f.text, f.heading].map(filingTitle).find((t) => t.length >= 12 && !BARE.test(t) && !/^\d/.test(t));
  const fallback = /credit rating/i.test(f.heading) ? "Credit rating disclosed to the exchange" : null;
  const shown = title ?? fallback;
  if (!shown || namesPrivateSource(shown)) return null;
  return {
    match_key: f.slug, title: shown, source: `Company filing with ${f.exchange}`, url: f.url, published_at: f.at,
    topic: topicOf(`${f.heading} ${shown}`), kind: "filing",
    // "Outcome of Board Meeting" recurs: the day keeps each one a story of its own.
    title_key: `${titleKey(shown).slice(0, 149)} ${f.at.slice(0, 10)}`,
  };
}

/** One results story a day: the same accounts are filed under three headings. Otherwise one per title. */
function distinct(stories: FiledStory[]): FiledStory[] {
  const kept = new Map<string, FiledStory>();
  for (const s of stories) {
    const id = s.topic === "results" ? `${s.match_key}|results|${s.published_at.slice(0, 10)}` : `${s.match_key}|${s.title_key}`;
    const known = kept.get(id);
    if (!known || s.title.length > known.title.length) kept.set(id, s);
  }
  return [...kept.values()];
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** NSE's debt-segment announcements that come from one of our companies. `slugs` maps a company key to its page. */
export function nseDebtStories(payload: unknown, slugs: ReadonlyMap<string, string>): FiledStory[] {
  if (!Array.isArray(payload)) return [];
  return distinct(payload.flatMap((raw): FiledStory[] => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const slug = slugs.get(companyKey(text(r.sm_name)));
    const url = text(r.attchmntFile);
    const at = nseTimestamp(text(r.an_dt));
    if (!slug || !at || !/^https:\/\/nsearchives\.nseindia\.(?:in|com)\//.test(url)) return [];
    const s = story({ slug, exchange: "NSE", heading: text(r.desc), text: text(r.attchmntText), url: encodeURI(decodeURI(url)), at: new Date(at).toISOString() });
    return s ? [s] : [];
  }));
}

const BSE_ATTACHMENT = "https://www.bseindia.com/xml-data/corpfiling/AttachLive/";

/** One company's BSE announcements page (AnnSubCategoryGetData, asked by its bond's scrip code). */
export function bseDebtStories(payload: unknown, slug: string): FiledStory[] {
  const rows = (payload as { Table?: unknown } | null)?.Table;
  if (!Array.isArray(rows)) return [];
  return distinct(rows.flatMap((raw): FiledStory[] => {
    const r = (raw ?? {}) as Record<string, unknown>;
    // The page is asked for by code, but only a filing that names the company is its own.
    if (companyKey(text(r.SLONGNAME)) !== slug) return [];
    const file = text(r.ATTACHMENTNAME);
    const at = bseTimestamp(r.NEWS_DT);
    if (!at || !/^[\w-]+\.pdf$/i.test(file)) return [];
    const s = story({ slug, exchange: "BSE", heading: text(r.NEWSSUB).replace(/^.*?-\s*\d{6}\s*-\s*/, ""), text: text(r.HEADLINE), url: `${BSE_ATTACHMENT}${file}`, at: new Date(at).toISOString() });
    return s ? [s] : [];
  }));
}
