// Companies new to a US exchange, from the SEC's daily lists of forms: a final prospectus and, within
// days of it, the exchange's certificate that the shares are approved for listing. Neither alone will do:
// a listed company files prospectuses for new shares, and an exchange certifies every new fund.
// Pure: sync-sec does the network.

const ARCHIVES = "https://www.sec.gov/Archives/";
const CERTIFICATE = "CERT";
/** 253G2 is the final paper of a small offering under Regulation A. 424B3 is left out: mostly resales, funds and notes. */
const FINAL_PAPERS = new Set(["424B4", "424B1", "253G2"]);
/** How many days the prospectus may come before the certificate, and after it. */
const DAYS_BEFORE = 7, DAYS_AFTER = 21;
const DAY_MS = 86_400_000;
/** The regulator's code for a company formed only to buy another. */
const BLANK_CHEQUE = "[6770]";

export type ListingForm = { cik: number; form: string; name: string; day: string; path: string };
export type UsListing = {
  cik: number;
  name: string;
  symbol: string | null;
  exchange: string | null;
  /** Dollars a share or unit. */
  price: number | null;
  /** Dollars, as the prospectus states it: what the whole offer came to. */
  size: number | null;
  /** The date on the prospectus, or the day it was filed when the cover gives none. */
  date: string;
  /** Formed only to buy another company. */
  shell: boolean;
  url: string;
};
export type UsListings = { listings: UsListing[]; until: string };

const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/** The prospectuses and certificates in one day's list. */
export function listingForms(list: string): ListingForm[] {
  return [...list.matchAll(/^(CERT|424B4|424B1|253G2)\s{2,}(.+?)\s{2,}(\d+)\s+(\d{4})(\d{2})(\d{2})\s+(edgar\/data\/\S+\.txt)\s*$/gm)]
    .map(([, form, name, cik, year, month, day, path]) => ({ cik: Number(cik), form, name, day: `${year}-${month}-${day}`, path }));
}

/** The first final prospectus of each company that has a certificate beside it. */
export function newListings(forms: readonly ListingForm[]): ListingForm[] {
  const certified = new Map<number, string[]>();
  for (const f of forms) if (f.form === CERTIFICATE) certified.set(f.cik, [...(certified.get(f.cik) ?? []), f.day]);
  const papers = forms.filter((f) => FINAL_PAPERS.has(f.form) && certified.get(f.cik)?.some((day) => { const gap = daysBetween(day, f.day); return gap >= -DAYS_BEFORE && gap <= DAYS_AFTER; }));
  const first = new Map<number, ListingForm>();
  for (const f of [...papers].sort((a, b) => a.day.localeCompare(b.day))) if (!first.has(f.cik)) first.set(f.cik, f);
  return [...first.values()];
}

/** The whole filing, which can run to 90 MB, and the page that lists its parts. */
export const filingUrl = (path: string): string => ARCHIVES + path;
const indexUrl = (path: string): string => ARCHIVES + path.replace(/\.txt$/, "-index.htm");

// ---------------------------------------------------------------------------
// The cover
// ---------------------------------------------------------------------------

/** Characters of plain text that hold the cover. Further in, prices are those of earlier rounds and of warrants. */
const COVER_LENGTH = 16_000;
/** A blank-cheque company's cover runs on for longer before it names its ticker. */
const SYMBOL_LENGTH = 32_000;
const TITLE_LENGTH = 600;
const LEAST_SIZE = 1_000_000;
const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", ldquo: "“", rdquo: "”", quot: '"', rsquo: "’", lsquo: "‘", mdash: "—", ndash: "–" };

function coverText(filing: string): string {
  const start = filing.indexOf("<TEXT>");
  return filing.slice(Math.max(0, start))
    .replace(/<(style|script|ix:header)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^<>]*>/g, " ")
    .replace(/&#(x?)([\da-f]+);/gi, (_, hex, code) => { const n = parseInt(code, hex ? 16 : 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " "; })
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/[\s\u200b\ufeff]+/g, " ")
    .slice(0, SYMBOL_LENGTH);
}

const amount = (text: string | undefined): number | null => { const n = Number(text?.replace(/,/g, "").replace(/\.$/, "")); return n > 0 ? n : null; };

/** The row of the price table: "Initial public offering price (1) $ 16.00 $ 150,000,000". */
const PRICE_ROW = /offering price(?: per [a-z ]{1,40})?(?: ?\(\d\))* ?(?:US)?\$ ?(\d[\d,.]*) (?:US)?\$ ?(\d[\d,.]*)/gi;
/** "The offering price per share is $18.00". Not "the offering price, less a discount of $1.12". */
const PRICE_SENTENCE = /offering price((?: [^$.,;]{0,60})?) (?:is|of|at|will be) (?:US)?\$ ?(\d[\d,.]*)/gi;

/** The price of a share or unit and what the whole offer came to. A blank-cheque company prints that sum above its name. */
function offerOf(cover: string): { price: number | null; size: number | null } {
  for (const [, each, total] of cover.matchAll(PRICE_ROW)) { const [price, size] = [amount(each), amount(total)]; if (price && size && size >= LEAST_SIZE) return { price, size }; }
  const said = [...cover.matchAll(PRICE_SENTENCE)].find(([, between]) => !/\b(?:less|discounts?|commissions?|exercise)\b/i.test(between));
  const price = amount(said?.[2]), title = amount(/\$ ?(\d{1,3}(?:,\d{3}){2,})(?![\d.])/.exec(cover.slice(0, TITLE_LENGTH))?.[1]);
  return { price, size: price ? title : null };
}

const EXCHANGE = "NYSE American|New York Stock Exchange|NYSE|Nasdaq|Cboe";
const EXCHANGE_NAMES: Record<string, string> = { "nyse american": "NYSE American", "new york stock exchange": "NYSE", nyse: "NYSE", nasdaq: "Nasdaq", cboe: "Cboe" };
/** The exchange named last before the ticker; without a ticker, the one the shares are approved for. */
function exchangeOf(cover: string, symbolAt: number | null): string | null {
  const named = symbolAt === null
    ? new RegExp(`approved (?:for|to)[^.]{0,120}?(${EXCHANGE})`, "i").exec(cover)?.[1]
    : cover.slice(Math.max(0, symbolAt - 120), symbolAt).match(new RegExp(EXCHANGE, "gi"))?.at(-1);
  return named ? EXCHANGE_NAMES[named.toLowerCase()] : null;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAY_WORDS = "([a-z]+) (\\d{1,2}) ?, (\\d{4})";
/** The date printed on the paper. One that is not from the days before it was filed belongs to another paper. */
function datedOn(cover: string, filed: string): string | null {
  const said = cover.matchAll(new RegExp(`(?:date of this (?:prospectus|offering circular) is|(?:prospectus|offering circular),? dated) ${DAY_WORDS}`, "gi"));
  // On its own the word also dates agreements, so it counts only in the title.
  const title = cover.slice(0, TITLE_LENGTH).matchAll(new RegExp(`\\bdated ${DAY_WORDS}`, "gi"));
  for (const [, month, day, year] of [...said, ...title]) {
    const at = MONTHS.indexOf(month.toLowerCase());
    if (at < 0) continue;
    const date = `${year}-${String(at + 1).padStart(2, "0")}-${day.padStart(2, "0")}`, gap = daysBetween(date, filed);
    if (gap >= 0 && gap <= DAYS_BEFORE) return date;
  }
  return null;
}

/** What the start of a prospectus says. A figure its cover does not state plainly is left out. */
export function parseListing(paper: ListingForm, filing: string): UsListing {
  const opening = coverText(filing), cover = opening.slice(0, COVER_LENGTH);
  const symbol = /under the (?:\w+ ){0,3}(?:symbols?|tickers?) [“"'‘]([A-Z][A-Z.]{0,5})\b/.exec(opening);
  return {
    cik: paper.cik, name: paper.name, ...offerOf(cover),
    symbol: symbol?.[1].replace(/\.$/, "") ?? null,
    exchange: exchangeOf(opening, symbol?.index ?? null),
    date: datedOn(cover, paper.day) ?? paper.day,
    shell: /STANDARD INDUSTRIAL CLASSIFICATION:[^\n]*/.exec(filing)?.[0].includes(BLANK_CHEQUE) ?? false,
    url: indexUrl(paper.path),
  };
}
