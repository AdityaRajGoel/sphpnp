/**
 * What a US company paid its chief executive, year by year, beside what its shareholders earned:
 * the "pay versus performance" table every company tags in its yearly shareholder meeting papers
 * (form DEF 14A, public domain). Pure; sync-sec does the network.
 */
import { MEETING, type SecFiling } from "./sec-filings.ts";

export type ChiefPay = { name: string | null; /** Salary, bonus and shares valued on the day they were given. */ total: number | null; /** The regulator's "actually paid": the same shares at later prices. */ paid: number | null };
export type PayYear = {
  end: string; chiefs: ChiefPay[]; /** The other top officers, on average. */ others: number | null;
  /** What $100 put into the shares, and into the company's chosen group, before the first year had become. */ holder: number | null; peers: number | null;
};

const TAGS = ["PeoTotalCompAmt", "PeoActuallyPaidCompAmt", "PeoName", "NonPeoNeoAvgTotalCompAmt", "TotalShareholderRtnAmt", "PeerGroupTotalShareholderRtnAmt"] as const;
type Tag = (typeof TAGS)[number];
const PERSON = "ecd:IndividualAxis";
/** Whether a figure is the chief executive's or the other officers'. Many papers leave it out for the chief. */
const POST = "ecd:ExecutiveCategoryAxis", CHIEF = "ecd:PeoMember";
const YEAR_DAYS = [350, 380] as const, DAY_MS = 86_400_000;
const YEARS = 5;

/** What a holding became covers every year since the table began, and some papers date it so. */
const SINCE_START: readonly Tag[] = ["TotalShareholderRtnAmt", "PeerGroupTotalShareholderRtnAmt"];

type Fact = { tag: Tag; end: string; person: string; text: string };

function factsIn(xml: string): Fact[] {
  const contexts = new Map<string, { end: string; person: string; isYear: boolean }>();
  for (const [, id, body] of xml.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const [start, end] = ["startDate", "endDate"].map((name) => new RegExp(`<(?:xbrli:)?${name}>\\s*(\\d{4}-\\d{2}-\\d{2})`).exec(body)?.[1]);
    const days = start && end ? (Date.parse(end) - Date.parse(start)) / DAY_MS : 0;
    const dims = [...body.matchAll(/<(?:xbrldi:)?explicitMember\b[^>]*\bdimension="([^"]+)"[^>]*>\s*([^<\s]+)/g)];
    // Any other axis splits a figure into its adjustments; only a person is a column of the table.
    const isColumn = dims.every(([, axis, member]) => axis === PERSON || (axis === POST && member === CHIEF));
    if (!end || days < YEAR_DAYS[0] || !isColumn) continue;
    contexts.set(id, { end, isYear: days <= YEAR_DAYS[1], person: dims.find(([, axis]) => axis === PERSON)?.[2] ?? "" });
  }
  return [...xml.matchAll(new RegExp(`<ecd:(${TAGS.join("|")})\\b([^>]*)>([^<]*)</`, "g"))].flatMap(([, tag, attributes, text]): Fact[] => {
    const context = contexts.get(/\bcontextRef="([^"]+)"/.exec(attributes)?.[1] ?? "");
    if (!context || !text.trim() || (!context.isYear && !SINCE_START.includes(tag as Tag))) return [];
    return [{ end: context.end, person: context.person, tag: tag as Tag, text: text.replace(/&amp;/g, "&").replace(/&#8217;|&#x2019;/gi, "’").replace(/&#160;|&#xa0;/gi, " ").replace(/\s+/g, " ").trim() }];
  });
}

/** "orcl:ClaytonMMagouyrkMember" is "Clayton M Magouyrk"; one word alone ("CookMember") is no name. */
function nameInTag(person: string): string | null {
  const words = person.replace(/^.*:/, "").replace(/Member$/, "").replace(/([a-z])(?=[A-Z])|([A-Z])(?=[A-Z][a-z])/g, "$1$2 ").trim();
  return words.includes(" ") ? words : null;
}

type Column = ChiefPay & { person: string };
const hasPay = (c: ChiefPay): boolean => !!c.total || !!c.paid;
/** Who held the post that year. Papers also tag a zero for each earlier chief, and may give one person's pay twice, with and without the name. */
function chiefsOf(own: readonly Fact[], amount: (tag: Tag, person: string) => number | null): ChiefPay[] {
  const people = [...new Set(own.filter((f) => f.tag === "PeoTotalCompAmt" || f.tag === "PeoActuallyPaidCompAmt").map((f) => f.person))];
  const all = people.map((person): Column => ({ person, name: own.find((f) => f.tag === "PeoName" && f.person === person)?.text ?? null, total: amount("PeoTotalCompAmt", person), paid: amount("PeoActuallyPaidCompAmt", person) }));
  const paid = all.some(hasPay) ? all.filter(hasPay) : all.slice(0, 1);
  const isRepeat = (c: Column): boolean => c.person === "" && paid.some((d) => d.person !== "" && (d.total === c.total || c.total === null) && (d.paid === c.paid || c.paid === null));
  const chiefs = paid.filter((c) => !isRepeat(c)), names = new Set(own.filter((f) => f.tag === "PeoName").map((f) => f.text));
  const only = chiefs.length === 1 && names.size === 1 ? [...names][0] : null;
  return chiefs.map(({ person, name, total, paid }) => ({ name: name ?? only ?? nameInTag(person), total, paid }));
}

/** Up to five years, newest first; null when the papers carry no such table. */
export function parsePay(xml: string): PayYear[] | null {
  const facts = factsIn(xml);
  const ends = [...new Set(facts.filter((f) => f.tag === "PeoTotalCompAmt").map((f) => f.end))].sort().reverse().slice(0, YEARS);
  const years = ends.map((end): PayYear => {
    const own = facts.filter((f) => f.end === end);
    const amount = (tag: Tag, person = ""): number | null => { const text = own.find((f) => f.tag === tag && f.person === person)?.text; const n = Number(text); return text && Number.isFinite(n) ? n : null; };
    return { end, chiefs: chiefsOf(own, amount), others: amount("NonPeoNeoAvgTotalCompAmt"), holder: amount("TotalShareholderRtnAmt"), peers: amount("PeerGroupTotalShareholderRtnAmt") };
  });
  return years.length > 0 ? years : null;
}

type Held = { symbol: string; cik: number; filings: SecFiling[] | null; pay_from: string | null };
/** The companies whose newest meeting papers have not been read yet. */
export const payDue = (rows: readonly Held[]): { symbol: string; cik: number; papers: string }[] =>
  rows.flatMap(({ symbol, cik, filings, pay_from }) => {
    const papers = filings?.find((f) => f.form === MEETING)?.url;
    return papers && papers !== pay_from ? [{ symbol, cik, papers }] : [];
  });
