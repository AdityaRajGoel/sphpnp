/** Which prospectus to read for an IPO: the exchanges' own copies, newest kind first. */
import { ipoNameKey } from "./ipo-listing-day.ts";

export type ProspectusKind = "prospectus" | "rhp" | "drhp";
export interface ProspectusDocument { kind: ProspectusKind; url: string; date: string | null }

/** One row of NSE's list of offer documents. Fields it has nothing for are empty strings or null. */
export interface OfferDocument {
  company: string;
  drhpAttach?: string | null; drhpDate?: string | null;
  rhpAttach?: string | null; rhpDate?: string | null;
  fpAttach?: string | null; fpDate?: string | null;
}
export interface IpoToRead {
  slug: string;
  name: string;
  open_date: string | null;
  documents: { kind: string; url: string }[] | null;
  /** The document last tried, so the same one is not fetched twice. */
  read_url: string | null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_MS = 86_400_000;
const LATE_DAYS = 60;
/** A company can file, withdraw and file again years later; a final document is weeks from its issue. */
const FINAL_DAYS = 120;
const DRAFT_DAYS = 1_100;
const HOSTS = /^https:\/\/(?:(?:www|listing)\.(?:bseindia|bsesme)\.com|nsearchives\.nseindia\.(?:com|in))\//;

/** "Rediff.com India Ltd." and "Rediff.com India Limited" are one company, with or without its "India". */
export const companyKey = (name: string): string =>
  ipoNameKey(name.replace(/\(.*?\)/g, " ").replace(/&/g, " and ")).replace(/\b(?:india|the|company|co|and)\b/g, "").replace(/ /g, "");

/** An exchange's own copy, over https: the only addresses read or linked. */
export const isExchangeDocument = (url: string): boolean => HOSTS.test(url);

/** "24-Dec-2026" -> "2026-12-24". */
export function filingDay(text: string | null | undefined): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(text ?? "");
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  return m && month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

const KINDS: Array<[ProspectusKind, "fpAttach" | "rhpAttach" | "drhpAttach", "fpDate" | "rhpDate" | "drhpDate", number]> = [
  ["prospectus", "fpAttach", "fpDate", FINAL_DAYS], ["rhp", "rhpAttach", "rhpDate", FINAL_DAYS], ["drhp", "drhpAttach", "drhpDate", DRAFT_DAYS],
];

/** Filed for this issue, and not for an earlier attempt by a company of the same name. */
function isForIssue(day: string | null, opens: string | null, daysBefore: number): boolean {
  if (!day || !opens) return daysBefore === DRAFT_DAYS;
  const before = (Date.parse(opens) - Date.parse(day)) / DAY_MS;
  return before >= -LATE_DAYS && before <= daysBefore;
}

export function documentFor(ipo: IpoToRead, offers: OfferDocument[]): ProspectusDocument | null {
  const key = companyKey(ipo.name);
  const own = key.length < 3 ? [] : offers.filter((o) => companyKey(o.company) === key);
  const linked = (kind: string) => ipo.documents?.find((d) => d.kind === kind && HOSTS.test(d.url) && /bse/.test(d.url))?.url;
  for (const [kind, attach, date, daysBefore] of KINDS) {
    const found = own
      .map((o) => ({ kind, url: (o[attach] ?? "").trim(), date: filingDay(o[date]) }))
      .filter((d) => HOSTS.test(d.url) && isForIssue(d.date, ipo.open_date, daysBefore))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
    if (found) return found;
    const bse = kind === "prospectus" ? undefined : linked(kind);
    if (bse) return { kind, url: new URL(bse).href, date: null };
  }
  return null;
}
