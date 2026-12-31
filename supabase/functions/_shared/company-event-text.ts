/** Cleaning what companies type into NSE's announcement forms: names, amounts, countries, placeholders. Pure: no I/O. */
import { withoutRelatives } from "./filing-privacy.ts";
import { clip } from "./xbrl-facts.ts";

const EMPTY = /^(?:n\.?\s?a\.?|nil|none|nill|null|tbd|yes|no|new|-+|\.+|0+(?:\.0+)?)$/i;
const POINTER = /\bnot (?:applicable|disclosed|listed|available|quantifiable)\b|^notlisted$|^(?:kindly |please )?(?:refer|see)\b|\bsame as (?:above|mentioned)|\brefer (?:above|remarks|press release|annexure)|^as (?:mentioned |stated )?above$|\b(?:cannot|can ?not|unable to) (?:be )?disclos|^confidential\b|\bundisclosed\b/i;
/** A pointer is a short field; a paragraph that happens to say "please refer" still says something. */
const POINTER_MAX = 130;

/** The text as filed, or null for the many ways of leaving a box empty. */
export function said(value: string | undefined | null): string | null {
  const text = (value ?? "").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "").replace(/\s+/g, " ").trim().replace(/^not applicable[\s.,;:-]+(?=\S)/i, "");
  if (text === "" || EMPTY.test(text)) return null;
  return text.length <= POINTER_MAX && POINTER.test(text) ? null : text;
}

export const short = (value: string | undefined | null, max: number): string | null => {
  const text = said(value);
  return text && clip(text, max);
};

const UNDECIDED = /^(?:yet )?to be (?:decided|determined|finali[sz]ed|intimated|announced|updated)\b|^not (?:yet )?(?:decided|determined|finali[sz]ed|fixed)\b|^as per (?:the )?(?:terms|contract|order|agreement|schedule|loa|work order)/i;

/** How long something takes, as filed; a bare date becomes yyyy-mm-dd. */
export function timeText(value: string | undefined | null): string | null {
  const text = said(value)?.replace(/^[•\-–\s]+/, "") ?? null;
  if (!text || UNDECIDED.test(text)) return null;
  const day = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\.?$/.exec(text);
  return day && Number(day[2]) <= 12 ? `${day[3]}-${day[2].padStart(2, "0")}-${day[1].padStart(2, "0")}` : clip(text, 160);
}

/** Descriptions of a customer the company would not name. */
const UNNAMED = /\b(?:renowned|reputed|prestigious|undisclosed|valued)\b|^(?:a|an|one|our|the) (?:leading|global|large|major|existing|domestic|international|multinational|private|key)\b|^(?:multiple|various|several|existing|international|domestic|overseas) (?:clients?|customers?|orders?|parties|entities)|^cum+[iu]lative|\bmultiple (?:customers|clients|entities)\b/i;
const PERSON = /^(?:mr|mrs|ms|miss|smt|shri|sri|dr|late)\b\.?/i;
const LEADING = /^(?:m\/s\.?|messrs\.?)\s*/i;

/** The short name a filing gives a party for its own use: ("LMB"), ("Target Company"), (hereinafter ...). */
const DEFINED_AS = /\s*[([]\s*(?:(?:hereinafter|hereafter|the|collectively|together)\b[^)\]]*|["'“”‘’][^)\]]*)[)\]]/gi;
/** A sentence about the parties, not a name. */
const SENTENCE = /\b(?:has|have) been (?:executed|entered|signed|received)\b|\byet to be incorporated\b|\bprotected from disclosure\b|\bagreements? (?:is|are|was|were|between|among)\b/i;

/** A company's name with a sentence about the order after it: "X Limited (formerly Y). Order to be executed under ...". */
const NAME_THEN_SENTENCE = /^(.{3,90}?\b(?:Limited|Ltd|LLP|Inc|Corporation|GmbH)\b\.?(?:\s*\([^)]*\))?)\.?\s+(?=(?:Order|LOA|Having|The|This|Contract|Work|It|For)\b)/;

/** A company or authority by name. A private person is never named. */
export function partyName(value: string | undefined | null): string | null {
  const whole = said(value)?.replace(LEADING, "").replace(DEFINED_AS, "").trim();
  const text = (whole?.match(NAME_THEN_SENTENCE)?.[1] ?? whole)?.replace(/[.,;:\s]+$/, (end) => (/^\./.test(end) ? "." : ""));
  if (!text || SENTENCE.test(text) || UNNAMED.test(text) || PERSON.test(text)) return null;
  const { party } = withoutRelatives(text, null);
  if (party !== text) return null;
  // "Candour India Services, Maharashtra." ends a sentence; "Ltd." and "B.V." end a name.
  return clip(/\b(?:ltd|pvt|co|inc|corp|llc|[a-z]\.[a-z])\.$/i.test(text) ? text : text.replace(/\.$/, ""), 160);
}

const COUNTRY: Record<string, string> = {
  domestic: "India", bharat: "India", indian: "India", usa: "United States", us: "United States", "u.s.a.": "United States", "u.s.a": "United States", "united states of america": "United States",
  uae: "United Arab Emirates", "u.a.e.": "United Arab Emirates", uk: "United Kingdom", "u.k.": "United Kingdom", england: "United Kingdom",
  "kingdom of saudi arabia": "Saudi Arabia", ksa: "Saudi Arabia", "the netherlands": "Netherlands", "sultanate of oman": "Oman", "republic of korea": "South Korea",
};
const COUNTRY_MAX = 40;

export function countryName(value: string | undefined | null): string | null {
  const text = said(value)?.replace(/\.$/, "");
  if (!text || text.length > COUNTRY_MAX || /&|,|\/|\band\b(?! (?:tobago|nevis|herzegovina|barbuda|futuna|principe))|\b(?:export|international|global|various|multiple|overseas)\b/i.test(text)) return null;
  const known = COUNTRY[text.toLowerCase()];
  if (known) return known;
  return text === text.toUpperCase() ? text.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : text;
}

const CRORE = 1e7;
const LAKH = 1e5;
/** Below this a filed "rupee" amount is really a number of crore or lakh. */
const SMALLEST_IN_RUPEES = 1e5;
/** GST, rounding and part-orders explain a gap of a few times; a slipped digit or unit is ten times or more. */
const UNIT_MISTAKE = 5;
/** More than any deal by an Indian company: ₹5 lakh crore. One order was filed at 5 crore crore. */
const LARGEST = 5e12;
const AMOUNT = /(?:(?:rs|inr|₹|rupees)\.?\s*)?([\d,]+(?:\.\d+)?)\s*(?:\/-)?\s*(crores?|crs?\b\.?|lakhs?|lacs?)/gi;
/** Million and billion are rupees only when the text says so. */
const WESTERN = /(?:rs|inr|₹)\.?\s*([\d,]+(?:\.\d+)?)\s*(million|mn|billion|bn)\b/gi;
const PLAIN = /(?:rs|inr|₹)\.?\s*([\d,]{6,}(?:\.\d+)?)/i;
const FOREIGN = /\b(?:usd|us\$|eur|euro|gbp|aed|sar|omr|jpy|cny|sgd)\b|\$|€|£/i;

const number = (text: string) => Number(text.replace(/,/g, ""));

/** Every amount the text states in rupees. */
function stated(text: string | null | undefined): number[] {
  if (!text) return [];
  const inUnits = [...text.matchAll(AMOUNT)].map((m) => number(m[1]) * (/^c/i.test(m[2]) ? CRORE : LAKH));
  const western = [...text.matchAll(WESTERN)].map((m) => number(m[1]) * (/^m/i.test(m[2]) ? 1e6 : 1e9));
  const plain = PLAIN.exec(text);
  return [...inUnits, ...western, ...(plain && number(plain[1]) >= SMALLEST_IN_RUPEES ? [number(plain[1])] : [])].filter((n) => n > 0);
}

/**
 * An amount in rupees. The form asks for rupees, but some type crore into it (20.82 for ₹20.82
 * crore), some leave it at 0, and a few type dollars; the text beside it settles which. An
 * amount the text contradicts, or whose unit nothing gives, is left out.
 */
export function rupees(filed: number | null, text: string | null | undefined): number | null {
  const value = inRupees(filed, text);
  return value !== null && value <= LARGEST ? value : null;
}

function inRupees(filed: number | null, text: string | null | undefined): number | null {
  const amounts = stated(text);
  if (filed !== null && filed >= SMALLEST_IN_RUPEES) {
    if (amounts.length === 0) return text && FOREIGN.test(text) && filed >= 1e9 ? null : filed;
    return amounts.some((a) => filed / a < UNIT_MISTAKE && a / filed < UNIT_MISTAKE) ? filed : null;
  }
  if (filed !== null && filed > 0) {
    const inUnit = amounts.find((a) => [CRORE, LAKH].some((unit) => Math.abs(a - filed * unit) <= a * 0.01));
    return inUnit === undefined ? null : Math.round(inUnit);
  }
  return amounts.length > 0 ? Math.round(amounts[0]) : null;
}

const words = (text: string | null) => (text ?? "").toLowerCase().replace(/&/g, " and ").replace(/\b(?:limited|ltd|private|pvt|the)\b/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 240);

/** The same event in a corrected filing has the same key. Orders are told apart by what was ordered. */
export function eventKey(symbol: string, event: { kind: string; date: string | null; party: string | null; title: string | null; amount: number | null; update: boolean }): string {
  const about = event.kind.startsWith("order") || event.party === null ? words(event.title) : "";
  const bare = event.party === null && event.title === null ? String(event.amount ?? "") : "";
  return [symbol, event.kind, event.date ?? "", words(event.party), about || bare, event.update ? "u" : ""].join("|");
}
