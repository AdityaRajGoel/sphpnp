/**
 * Holders of more than 5% of a company, from the schedules 13D and 13G they file with the SEC
 * (public domain; tagged data since December 2024). A 13G is a passive holder's form, a 13D that
 * of one who may seek influence. Pure; sync-sec does the network.
 */
export type StakeFiling = { accession: string; form: string; date: string };
export type Stake = {
  accession: string; cik: number; holder: string; /** Others who report the same shares on this form. */ others: number;
  percent: number; shares: number | null; /** The day the holding stood at. */ as_of: string | null; filed: string; active: boolean; url: string;
  /** Everyone named on the form, the holder included. */ people: string[];
};

const FORM = /^SCHEDULE 13[DG](?:\/A)?$/;
/** A holder of 5% renews the form at least yearly, bar one who has not moved. */
const KEPT_MONTHS = 24;
const NEWEST = 120;
/** A filing's number starts with whoever sent it in. */
const sentBy = (accession: string): number => Number(accession.split("-")[0]);

/** The stake forms in the regulator's list of a company's filings, newest first. Those it sent in itself are about others: a bank's fill the list. */
export function stakeFilings(json: unknown, today: Date): StakeFiling[] {
  const recent = (json as { filings?: { recent?: Record<string, unknown[]> } } | null)?.filings?.recent;
  if (!Array.isArray(recent?.form)) return [];
  const own = Number((json as { cik?: string | number }).cik);
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - KEPT_MONTHS, today.getUTCDate())).toISOString().slice(0, 10);
  return recent.form.flatMap((form, i): StakeFiling[] => {
    const accession = recent.accessionNumber?.[i], date = recent.filingDate?.[i];
    return typeof form === "string" && FORM.test(form) && typeof accession === "string" && typeof date === "string" && date >= since && sentBy(accession) !== own ? [{ accession, form, date }] : [];
  }).slice(0, NEWEST);
}

export const stakeUrl = (cik: number, accession: string): string => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replaceAll("-", "")}/primary_doc.xml`;
/** The same form as a reader sees it. */
export const stakePageUrl = (cik: number, accession: string): string => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replaceAll("-", "")}/${accession}-index.htm`;

const plainText = (text: string): string => text.replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const first = (xml: string, ...tags: string[]): string | null => { for (const tag of tags) { const m = new RegExp(`<(?:\\w+:)?${tag}>\\s*([^<]*?)\\s*<`).exec(xml); if (m?.[1]) return plainText(m[1]); } return null; };
const amount = (text: string | null): number | null => { const n = Number(text?.replace(/[,%\s]/g, "")); return text && Number.isFinite(n) ? n : null; };
/** "03/31/2026" */
const isoDay = (text: string | null): string | null => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text ?? ""); return m ? `${m[3]}-${m[1]}-${m[2]}` : null; };

/** The largest holder on a form: a fund, its manager and the manager's owner each report the same shares. Null when it is about another company or gives no share. */
export function parseStake(xml: string, cik: number, { accession, form, date }: StakeFiling): Stake | null {
  if (Number(first(xml, "issuerCik", "issuerCIK")) !== cik) return null;
  const people = [...xml.matchAll(/<((?:\w+:)?(?:coverPageHeaderReportingPersonDetails|reportingPersonInfo))>([\s\S]*?)<\/\1>/g)].flatMap(([, , person]) => {
    const holder = first(person, "reportingPersonName"), percent = amount(first(person, "classPercent", "percentOfClass"));
    return holder && percent !== null && percent >= 0 && percent <= 100 ? [{ holder, percent, shares: amount(first(person, "reportingPersonBeneficiallyOwnedAggregateNumberOfShares", "aggregateAmountOwned")) }] : [];
  });
  if (people.length === 0) return null;
  const top = people.reduce((best, p) => (p.percent > best.percent ? p : best));
  return { accession, cik, ...top, people: people.map((p) => p.holder), others: people.length - 1, as_of: isoDay(first(xml, "eventDateRequiresFilingThisStatement", "dateOfEvent")), filed: date, active: form.startsWith("SCHEDULE 13D"), url: stakePageUrl(cik, accession) };
}

const SMALLEST = 5;
const nameKey = (holder: string): string => holder.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(?:the|inc|llc|ltd|lp|l p|corp|corporation|co|plc)\b/g, "").replace(/\s+/g, " ").trim();
const names = (stake: Stake, holder: string): boolean => stake.people.some((p) => nameKey(p) === nameKey(holder));
/**
 * Each holder's newest form, largest first. One who has gone below 5% says so on a last form and drops out.
 * ponytail: classes of stock are not told apart, so a holder's form on class C takes the place of the one on class A.
 */
export function currentStakes(stakes: readonly Stake[]): Stake[] {
  const newest = new Map<string, Stake>();
  for (const s of [...stakes].sort((a, b) => a.filed.localeCompare(b.filed) || a.accession.localeCompare(b.accession))) {
    // A form replaces an earlier one that names its holder, or whose holder it names: funds and their manager
    // take turns at the top. The same shares under another name are a holding passed on, to an estate or a new parent.
    for (const [key, held] of newest) if (names(s, held.holder) || names(held, s.holder) || (s.shares !== null && s.shares === held.shares)) newest.delete(key);
    newest.set(nameKey(s.holder), s);
  }
  return [...newest.values()].filter((s) => s.percent >= SMALLEST).sort((a, b) => b.percent - a.percent);
}

/** Every form read so far, by its number. Null for one that is about another company or gives no share. */
export type StakeRead = Record<string, Stake | null>;
type Held = { symbol: string; cik: number; stake_forms: StakeFiling[] | null; stakes_read: StakeRead | null };
type Due = { symbol: string; cik: number; unread: StakeFiling[]; read: StakeRead; stakes: Stake[] };
/** The companies with forms not read yet, or read ones that have left the list: those are forgotten, and their holders with them. */
export const stakesDue = (rows: readonly Held[]): Due[] =>
  rows.flatMap(({ symbol, cik, stake_forms, stakes_read }) => {
    const forms = stake_forms ?? [], held = stakes_read ?? {}, unread = forms.filter((f) => !Object.hasOwn(held, f.accession));
    const read = Object.fromEntries(forms.filter((f) => Object.hasOwn(held, f.accession)).map((f) => [f.accession, held[f.accession]]));
    return unread.length > 0 || Object.keys(read).length < Object.keys(held).length ? [{ symbol, cik, unread, read, stakes: currentStakes(Object.values(read).filter((s) => s !== null)) }] : [];
  });
