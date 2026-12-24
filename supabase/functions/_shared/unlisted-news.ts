/**
 * The news, deals and filings timeline on the unlisted company pages: which headlines are
 * about a company, and what kind of change each one reports. Every company gets the same
 * treatment, from a keyless Google News search and from listed companies' own BSE filings
 * that name it ("work order from Onix Renewables", "IFC invests in GFCL EV").
 *
 * A topic says what a headline is about, never whether it is good or bad.
 *
 * Pure: no fetch, no Deno APIs.
 */
import { rssItems, type NewsItem } from "./google-news.ts";
import { namesPrivateSource } from "./private-sources.ts";

export type NewsTopic = "order" | "deal" | "ipo" | "results" | "rating" | "people" | "business" | "legal" | "other";

export interface CompanyStory extends NewsItem {
  topic: NewsTopic;
  /** "filing": a listed company's own exchange filing that names this company. */
  kind: "news" | "filing";
  /** The headline as lowercase words: the same story from two fetches is one row. */
  title_key: string;
}

const MONEY = String.raw`(?:₹|rs\.?|inr|\$|usd|us\$|€)\s?[\d,.]+|\d[\d,.]*\s?(?:crore|cr|million|mn|billion|bn|lakh)\b`;

/**
 * Checked in this order, first match wins: a court fight over a stake is a legal story, and a
 * pre-IPO funding round is a deal, not an IPO filing.
 */
const TOPICS: ReadonlyArray<readonly [Exclude<NewsTopic, "other">, RegExp]> = [
  ["legal", /\b(?:high court|supreme court|\w+ hc|court|nclt|nclat|tribunal|arbitrat\w*|insolvency|ibc|bankrupt\w*|liquidat\w*|default(?:s|ed)|unpaid dues|penalt\w*|fined?|compounding fee|show[- ]cause|demand notice|tax demand|(?<!cyber )fraud|scam|probe[sd]?|investigat\w*|raids?|enforcement directorate|cci|lawsuit|sues?|sued|legal notice|killed|deaths?|dies?|died|accident|fir|arrest\w*|ban(?:s|ned)|sanction(?:s|ed))\b/i],
  ["deal", new RegExp(String.raw`\b(?:acqui(?:re|res|red|ring|sition)|merger|merges?|merging|amalgamat\w*|demerger|takeover|buyout|buys? out|(?:buys?|sells?|picks? up|offloads?|exits?|divests?|hikes?|raises?|acquires?) .{0,40}\bstake|to buy .{0,40}\b(?:arm|unit|business|division)|stake (?:sale|buy)|joint venture|jv|funding|fundrais\w*|series [a-h]|pre-?ipo (?:round|placement)|venture debt|debt financ\w*|preferential (?:issue|allotment)|rights issue|buyback|invests?|investment (?:of|from|in)|infus(?:es|ion)|inter[- ]corporate loan|valued at|secondary sale|issues .{0,20}\bshares)\b|\b(?:rais(?:es?|ed|ing)|bags?|secures?|secured|gets?|closes?|receives?) .{0,30}(?:${MONEY})(?!.{0,28}\b(?:orders?|contract|project|loi|loa)\b).{0,40}\b(?:funding|round|debt|equity|loan|capital|investors?|hnis?|valuation|from|to|for)\b|\brais(?:es?|ed|ing) .{0,20}(?:${MONEY})`, "i")],
  ["rating", /\b(?:crisil|icra|care ratings?|careedge|india ratings|ind-ra|acuit[eé]|brickwork|infomerics|moody'?s|fitch|s&p)\b.*\b(?:rat(?:es?|ed|ing|ings)|upgrad\w*|downgrad\w*|reaffirm\w*|outlook)\b|\bcredit rating\b/i],
  ["ipo", /\b(?:ipos?|drhp|udrhp|rhp|red herring|sebi (?:nod|approval|clearance)|go(?:es|ing)? public|public issue|stock market debut|listing plans?|to list|confidential(?:ly)? files?)\b/i],
  ["order", /\b(?:(?:work|purchase|supply|export|repeat|new|fresh|bags?|wins?|secures?|receives?|gets?) orders?|orders? (?:worth|from|for|book|win)|contract(?:s|ed)?|tender|letter of (?:intent|award|acceptance)|loi|loa|mou|memorandum of understanding|partners(?:hip|hips)?|partnered|tie[- ]?up|ties up|collaborat\w*|agreement|teams up|joins hands|ppa|power purchase|award of order|receipt of order)\b/i],
  ["results", /\b(?:profits?|loss(?:es)?|revenues?|results|earnings|ebitda|turnover|net worth|q[1-4]|[1-4]q ?fy|h[12] ?fy|9m ?fy|fy ?'?\d{2,4}|quarter\w*|half-year\w*|dividend|premium income|aum|loan book)\b/i],
  ["people", /\b(?:appoint\w*|re-?appoint\w*|names? .{0,40}\b(?:ceo|cfo|coo|cto|md|chair\w*|president|head|director)|new (?:ceo|cfo|coo|cto|md|chair\w*)|(?:ceo|cfo|coo|cto|md|chair\w*|managing director|president|director|(?:co-?)?founder|auditor)\b.{0,40}\b(?:resign\w*|quits?|steps? down|steps? in|exits?|joins?|retires?)|(?:resign\w*|resignation|exit) of|joins? .{0,40}\bas .{0,30}\b(?:ceo|cfo|coo|cto|chief|md|president|head|director|chair\w*)|layoffs?|lays? off)\b/i],
  ["business", /\b(?:launch\w*|unveil\w*|introduc\w*|roll(?:s|ed)? out|expand\w*|expansion|opens?|opened|inaugurat\w*|plants?|factory|facility|capacity|commission\w*|manufactur\w*|new (?:store|stores|product|route|routes|flight|flights|service|unit|line|brand)|showroom|refinery|shutdown|restart\w*|enters?|foray\w*|rebrand\w*|renam\w*|award(?:s|ed)?|wins?|patent)\b/i],
];

/** Order words that are not orders: "HC order", "gag order". */
const COURT_ORDER = /\b(?:hc|sc|court|cci|sebi|rbi|nclt|gst)(?:'s)? orders?\b/i;

/** The competition regulator clearing a merger is news of the merger, not a case. */
const MERGER_CLEARED = /\bcci\b.{0,15}\b(?:approv\w*|clear\w*|nod)\b/i;
/** An exchange's futures contracts are its products, not contracts it won. */
const TRADED_CONTRACT = /\b(?:futures?|options?|derivatives?|rainfall|weather) contracts?\b/gi;
/** A celebrity signing: neither an appointment nor an order. */
const ADVERT = /\b(?:brand ambassador|ad campaign|tv campaign|tvc)\b/i;

/** What kind of change a headline reports. */
export function classifyHeadline(title: string): NewsTopic {
  if (COURT_ORDER.test(title)) return "legal";
  if (MERGER_CLEARED.test(title)) return "deal";
  if (ADVERT.test(title)) return "other";
  const text = title.replace(TRADED_CONTRACT, " ");
  return TOPICS.find(([, pattern]) => pattern.test(text))?.[0] ?? "other";
}

/** Topics that change what the company is or earns: shown ahead of ordinary coverage. */
export const MAJOR_TOPICS: ReadonlySet<NewsTopic> = new Set(["order", "deal", "ipo", "results", "rating", "people", "legal"]);

/** Advice and price-tip headlines: the site is data only, so it does not carry them. */
const ADVICE = /\b(?:should (?:you|i|investors)\b|buy or (?:sell|avoid|not)|buy, sell|(?:must|best|top) .{0,20}(?:stocks?|shares?) to buy|target price|price target|multibagger|stocks? to (?:buy|watch)|subscribe or (?:avoid|not|skip)|apply or (?:avoid|not|skip)|how to (?:buy|invest)|share price (?:today|live|target)|target prices?|upside|bullish|bearish|(?:retains?|keeps?|maintains?|reiterates?|initiates?) .{0,40}\b(?:buy|add|accumulate|hold|reduce|sell|neutral|coverage)|brokerages?|circuit|(?:nifty|sensex) (?:target|at)|₹\s?[\d,.]+ target|pre-?ipo (?:names|stocks|shares))\b/i;
/** Shopping and vacancy pages that Google News carries for consumer brands. */
const RETAIL_NOISE = /\b(?:coupons?|promo code|discounts?|% off|best deals|sale (?:starts|begins|live|date|dates)|big billion days?|sale:|bank offers?|recruitment|vacanc(?:y|ies)|hiring for|walk-?in|horoscope|quiz|answers today|dream11|playing xi|live score|scorecard|highlights|obituary|funeral)\b/i;
/** Social posts and generated company-profile pages, not reporting. */
const NOT_NEWS_SOURCE = /\b(?:linkedin|facebook|instagram|youtube|reddit|quora|tracxn|multibagg|scanx)\b/i;
const PROFILE_PAGE = /\b(?:funding rounds? & list|list of (?:investors|investments)|latest shareholding|revenue breakdown|shareholding pattern|check issue date|company profile)\b/i;
/** Sites that sell unlisted shares, whatever they call themselves. */
const DEALER = /unlisted|pre-?ipo\b.*\b(?:shares?|price)|planify|precize|altius|wwipl/i;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches any of the names as whole words ("Onix Renewable" also matches "Onix Renewables"). */
export function nameMatcher(names: readonly string[]): RegExp | null {
  const parts = names.map((n) => n.trim()).filter((n) => n.length >= 3).map((n) => escapeRegExp(n).replace(/\s+/g, "\\s+"));
  return parts.length ? new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${parts.join("|")})s?(?:$|[^\\p{L}\\p{N}])`, "iu") : null;
}

const quoted = (names: readonly string[]) => {
  const list = names.map((n) => `"${n.replace(/"/g, "")}"`);
  return list.length > 1 ? `(${list.join(" OR ")})` : list[0] ?? "";
};

/** Every story of the last year that names the company. */
export const companyNewsQuery = (names: readonly string[]): string => `${quoted(names)} when:1y`;

/** The same year, business changes only: for a company covered so much that the first search is all recent chatter. */
export const companyDealsQuery = (names: readonly string[]): string =>
  `${quoted(names)} (order OR contract OR acquires OR stake OR funding OR merger OR profit OR revenue OR appoints OR plant) when:1y`;

/** Years of older coverage searched when the last one says little: small companies make news rarely. */
export const ARCHIVE_YEARS = 3;
/** Fewer stories than this in a year, and the archive is searched too. */
export const THIN_COVERAGE = 5;

/** Everything since ARCHIVE_YEARS ago. */
export function companyArchiveQuery(names: readonly string[], now: Date): string {
  const from = new Date(Date.UTC(now.getUTCFullYear() - ARCHIVE_YEARS, now.getUTCMonth(), now.getUTCDate()));
  return `${quoted(names)} after:${from.toISOString().slice(0, 10)}`;
}

/** Google returns at most 100 stories; this many means older ones were cut off. */
export const FEED_NEARLY_FULL = 90;

const words = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const titleKey = (title: string): string => words(title).slice(0, 160);

/** Share of words two headlines have in common, 0 to 1. */
function similarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared || 1);
}

const SAME_STORY = 0.5;
const SAME_STORY_DAYS = 5;

/** Newest first, with several papers' versions of one story reduced to the newest. */
export function dedupeStories(stories: readonly CompanyStory[]): CompanyStory[] {
  const kept: Array<{ story: CompanyStory; bag: Set<string>; at: number }> = [];
  for (const story of [...stories].sort((a, b) => b.published_at.localeCompare(a.published_at))) {
    const bag = new Set(words(story.title).split(" ").filter((w) => w.length > 2));
    const at = Date.parse(story.published_at);
    const repeat = kept.some((k) => k.story.title_key === story.title_key
      || (Math.abs(k.at - at) <= SAME_STORY_DAYS * 86_400_000 && similarity(k.bag, bag) >= SAME_STORY));
    if (!repeat) kept.push({ story, bag, at });
  }
  return kept.map((k) => k.story);
}

const showable = (title: string, source: string) =>
  !ADVICE.test(title) && !RETAIL_NOISE.test(title) && !PROFILE_PAGE.test(title) && !NOT_NEWS_SOURCE.test(source) && !DEALER.test(`${source} ${title}`) && !namesPrivateSource(`${title} ${source}`);

/** How to tell a story about one company from a story that only mentions its name. */
export interface StoryRules {
  /** Names headlines use, the most common first: searched for, and one must be in the headline. */
  names: readonly string[];
  /** Shorter names a headline may use, too common to search for alone ("Merino"). */
  titles?: readonly string[];
  /** Keep only business changes: a shop's ordinary coverage is not about the company. */
  businessOnly?: boolean;
  /** The headline must open with the company: brokers and exchanges are quoted in everyone else's news. */
  subjectOnly?: boolean;
  /** The headline must also match this. */
  require?: RegExp;
  /** Another company with the same words in its name. */
  exclude?: RegExp;
}

/** A name this near the start is the headline's subject ("Why Moody's downgraded ..." is not). */
const SUBJECT_WITHIN = 14;

/** The stories in an RSS answer that are about the company, sorted into topics. */
export function companyStories(xml: string, rules: StoryRules): CompanyStory[] {
  const matcher = nameMatcher([...rules.names, ...(rules.titles ?? [])]);
  if (!matcher) return [];
  const out: CompanyStory[] = [];
  for (const item of rssItems(xml)) {
    const at = item.title.search(matcher);
    if (at < 0 || (rules.subjectOnly && at > SUBJECT_WITHIN) || !showable(item.title, item.source)) continue;
    if (rules.exclude?.test(item.title) || (rules.require && !rules.require.test(item.title))) continue;
    const topic = classifyHeadline(item.title);
    if (rules.businessOnly && !MAJOR_TOPICS.has(topic)) continue;
    out.push({ ...item, topic, kind: "news", title_key: titleKey(item.title) });
  }
  return out;
}

/** At most `limit` stories, business changes first, then the newest of the rest; returned newest first. */
export function selectStories(stories: readonly CompanyStory[], limit: number): CompanyStory[] {
  const unique = dedupeStories(stories);
  const major = unique.filter((s) => MAJOR_TOPICS.has(s.topic));
  const rest = unique.filter((s) => !MAJOR_TOPICS.has(s.topic));
  return [...major, ...rest].slice(0, limit).sort((a, b) => b.published_at.localeCompare(a.published_at));
}

/** A row of bse_announcements. */
export interface ListedFiling {
  symbol: string;
  subject: string | null;
  summary: string | null;
  attachment_url: string | null;
  published_at: string;
}

/** Subjects that name the rule, not the event: the summary says what happened. */
const GENERIC_SUBJECT = /^(?:announcement under|disclosure under|intimation(?: under)?\b.{0,20}$|general|press release|update)/i;
/** What a listed company's filing about someone else is worth showing for. */
const FILING_TOPICS: ReadonlySet<NewsTopic> = new Set(["order", "deal", "ipo", "people", "legal"]);
const MAX_FILING_TITLE = 240;

/** Listed companies' filings that name this company and report an order, deal, IPO step, appointment or legal matter. */
export function filingStories(rows: readonly ListedFiling[], names: readonly string[], listedName: (symbol: string) => string): CompanyStory[] {
  const matcher = nameMatcher(names);
  if (!matcher) return [];
  const out: CompanyStory[] = [];
  for (const row of rows) {
    const subject = (row.subject ?? "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
    const summary = (row.summary ?? "").replace(/\s+/g, " ").trim();
    const text = `${subject} ${summary}`;
    if (!row.attachment_url?.startsWith("https://") || !matcher.test(text) || /clarification sought/i.test(subject)) continue;
    const topic = classifyHeadline(text);
    if (!FILING_TOPICS.has(topic)) continue;
    const chosen = (GENERIC_SUBJECT.test(subject) || !matcher.test(subject)) && matcher.test(summary) ? summary : subject;
    const title = chosen.length > MAX_FILING_TITLE ? `${chosen.slice(0, chosen.lastIndexOf(" ", MAX_FILING_TITLE))}…` : chosen.replace(/\s*\.{3,}$/, "…");
    if (!showable(title, "")) continue;
    out.push({
      title, source: `BSE filing by ${listedName(row.symbol)}`, url: row.attachment_url,
      published_at: new Date(row.published_at).toISOString(), topic, kind: "filing", title_key: titleKey(title),
    });
  }
  return out;
}
