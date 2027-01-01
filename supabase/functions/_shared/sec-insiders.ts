/**
 * What directors, senior managers and holders of a tenth or more buy and sell for themselves, from
 * the form 4 each files with the SEC within two business days (public domain). Past quarters come
 * as one archive of tables; the days since come from the regulator's daily list of filings. Pure.
 *
 * Only purchases and sales on the market count: grants, gifts, options used and shares kept back
 * for tax are pay, not a choice to deal. Corrected forms (4/A) are left out, or one deal would count twice.
 */
const ARCHIVES = "https://www.sec.gov/Archives/";
export const INSIDER_SETS_URL = "https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets";

export type InsiderTrade = {
  accession: string; cik: number; traded: string; kind: "bought" | "sold"; filed: string;
  name: string; role: string | null;
  shares: number; /** Dollars a share, averaged over the form's deals of that day; null when missing or plainly mistyped. */ price: number | null; value: number | null;
  /** Held directly after the last of these deals. */ held: number | null;
  /** Under a plan set up in advance (rule 10b5-1). Null on forms that do not say. */ planned: boolean | null;
};
type Deal = { traded: string; code: string; shares: number; price: number | null; held: number | null; direct: boolean };
type Form = { accession: string; cik: number; filed: string; name: string; role: string | null; planned: boolean | null; deals: Deal[] };

const KINDS: Record<string, InsiderTrade["kind"]> = { P: "bought", S: "sold" };
const round = (n: number, digits: number): number => Number(n.toFixed(digits));

/** One line for each day and direction: a sale is often filled in dozens of small deals. */
function linesOf({ deals, ...form }: Form): InsiderTrade[] {
  const groups = new Map<string, Deal[]>();
  // A deal dated after its own form is a typing error, and its real day is unknown.
  for (const deal of deals) if (KINDS[deal.code] && deal.shares > 0 && deal.traded <= form.filed) groups.set(`${deal.traded} ${deal.code}`, [...(groups.get(`${deal.traded} ${deal.code}`) ?? []), deal]);
  return [...groups.values()].map((group) => {
    const shares = group.reduce((sum, d) => sum + d.shares, 0);
    const value = group.every((d) => d.price) ? group.reduce((sum, d) => sum + d.shares * d.price!, 0) : null;
    return { ...form, traded: group[0].traded, kind: KINDS[group[0].code], shares: round(shares, 0), price: value === null ? null : round(value / shares, 4), value: value === null ? null : round(value, 0), held: group.filter((d) => d.direct).at(-1)?.held ?? null };
  });
}

// ---------------------------------------------------------------------------
// Names and roles
// ---------------------------------------------------------------------------

const SUFFIX = /^(?:jr|sr|ii|iii|iv|md|phd)\.?$/i;
const BUSINESS = /\b(?:inc|corp|llc|ltd|lp|l\.p|llp|plc|co|fund|trust|partners|capital|holdings?|group|management|ventures?|advisors?|foundation|company|n\.v|s\.a|ag|gmbh)\b\.?/i;
const properCase = (word: string): string => (/^[A-Z'’.-]{3,}$/.test(word) ? word.toLowerCase().replace(/(^|[-'’])([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase()) : word);

/** The form writes "Newstead Jennifer" and "HUANG JEN HSUN"; a reader expects the first name first. */
export function personName(filed: string): string {
  const text = filed.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  if (BUSINESS.test(text)) return text;
  const words = text.replace(/,/g, "").split(" ").map(properCase);
  if (words.length < 2) return words.join(" ");
  const suffixes = words.filter((w, i) => i > 0 && SUFFIX.test(w)).map((w) => (/^[iv]+$/i.test(w) ? w.toUpperCase() : w)), names = words.filter((w, i) => i === 0 || !SUFFIX.test(w));
  return [...names.slice(1), names[0], ...suffixes].join(" ");
}

type Relation = { director: boolean; officer: boolean; large: boolean; title: string };
function roleOf({ director, officer, large, title }: Relation): string | null {
  const post = title.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  if (officer && post && !/^see remarks?/i.test(post)) return post;
  return officer ? "Senior manager" : director ? "Director" : large ? "Holds 10% or more" : null;
}

// ---------------------------------------------------------------------------
// One form
// ---------------------------------------------------------------------------

const isYes = (text: string | null): boolean => text === "1" || text === "true";
const inside = (xml: string, tag: string): string | null => new RegExp(`<${tag}>\\s*(?:<value>)?\\s*([^<]*?)\\s*<`).exec(xml)?.[1] ?? null;
const amount = (xml: string, tag: string): number | null => { const text = inside(xml, tag); const n = Number(text); return text && Number.isFinite(n) ? n : null; };

/** The deals in one form 4, or an empty list when it reports none on the market. */
export function parseForm4(text: string, accession: string, filed: string): InsiderTrade[] {
  const xml = /<ownershipDocument>[\s\S]*<\/ownershipDocument>/.exec(text)?.[0] ?? "";
  const cik = Number(inside(xml, "issuerCik")), owner = /<reportingOwner>[\s\S]*?<\/reportingOwner>/.exec(xml)?.[0] ?? "", name = inside(owner, "rptOwnerName");
  if (inside(xml, "documentType") !== "4" || !cik || !name) return [];
  const plan = inside(xml, "aff10b5One");
  const deals = [...xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)].flatMap(([, deal]): Deal[] => {
    const traded = inside(deal, "transactionDate")?.slice(0, 10) ?? "", code = inside(deal, "transactionCode") ?? "", shares = amount(deal, "transactionShares");
    return /^\d{4}-\d{2}-\d{2}$/.test(traded) && shares ? [{ traded, code, shares, price: amount(deal, "transactionPricePerShare") || null, held: amount(deal, "sharesOwnedFollowingTransaction"), direct: inside(deal, "directOrIndirectOwnership") !== "I" }] : [];
  });
  const role = roleOf({ director: isYes(inside(owner, "isDirector")), officer: isYes(inside(owner, "isOfficer")), large: isYes(inside(owner, "isTenPercentOwner")), title: inside(owner, "officerTitle") ?? "" });
  return linesOf({ accession, cik, filed, name: personName(name), role, planned: plan ? isYes(plan) : null, deals });
}

// ---------------------------------------------------------------------------
// The daily list
// ---------------------------------------------------------------------------

const quarterOf = (day: string): string => `${day.slice(0, 4)}/QTR${Math.ceil(Number(day.slice(5, 7)) / 3)}`;
/** The lists of days from one day to another, a list for each quarter and none passed over. */
export function daysListUrls(from: string, to: string): string[] {
  const urls: string[] = [];
  for (let year = Number(from.slice(0, 4)), month = Number(from.slice(5, 7)); ; month += 3) {
    if (month > 12) { year += 1; month -= 12; }
    const quarter = quarterOf(`${year}-${String(month).padStart(2, "0")}-01`);
    if (quarter > quarterOf(to)) return urls;
    urls.push(`${ARCHIVES}edgar/daily-index/${quarter}/index.json`);
  }
}
/**
 * Whether the quarters' folders could be read. In the first days of a quarter its folder is not there
 * yet, and the SEC says so with a 404 or, on 1 Jan 2027, a 403. A 403 alone could be a block on us, so
 * it counts as "not there yet" only when an earlier quarter's folder opened in the same run.
 */
export const foldersOpened = (folders: { status: number; body: unknown }[]): boolean =>
  folders.every((f, i) => Boolean(f.body) || (i === folders.length - 1 && (f.status === 404 || (f.status === 403 && i > 0))));
export const dayUrl = (day: string): string => `${ARCHIVES}edgar/daily-index/${quarterOf(day)}/form.${day.replaceAll("-", "")}.idx`;

/** The days a quarter's folder has a list for, oldest first. Weekends and holidays have none. */
export function daysListed(json: unknown): string[] {
  const items = (json as { directory?: { item?: { name?: string }[] } } | null)?.directory?.item;
  if (!Array.isArray(items)) return [];
  return items.flatMap(({ name }) => { const m = /^form\.(\d{4})(\d{2})(\d{2})\.idx/.exec(name ?? ""); return m ? [`${m[1]}-${m[2]}-${m[3]}`] : []; }).sort();
}

/** The form 4 filings of a day that name one of our companies. A form stands under its company and under its owner. */
export function formsOfDay(list: string, ours: ReadonlySet<number>): { accession: string; url: string }[] {
  const found = new Map<string, string>();
  for (const [, cik, path, accession] of list.matchAll(/^4\s{2,}.*?\s(\d+)\s+\d{8}\s+(edgar\/data\/\d+\/([\d-]+)\.txt)\s*$/gm)) if (ours.has(Number(cik))) found.set(accession, ARCHIVES + path);
  return [...found].sort(([a], [b]) => a.localeCompare(b)).map(([accession, url]) => ({ accession, url }));
}

// ---------------------------------------------------------------------------
// A quarter's archive
// ---------------------------------------------------------------------------

export type InsiderSet = { quarter: string; end: string; url: string };
const QUARTER_ENDS = ["03-31", "06-30", "09-30", "12-31"];
/** The archives on the regulator's page, newest first. */
export function insiderSets(html: string): InsiderSet[] {
  const sets = [...html.matchAll(/href="(\/files\/[^"]*\/(\d{4})q([1-4])_form345\.zip)"/g)].map(([, path, year, q]) => ({ quarter: `${year}q${q}`, end: `${year}-${QUARTER_ENDS[Number(q) - 1]}`, url: `https://www.sec.gov${path}` }));
  return [...new Map(sets.map((s) => [s.quarter, s])).values()].sort((a, b) => b.end.localeCompare(a.end));
}

/** How far the forms have been read: the archives, then every day up to `day`, then the next one up to the form `after`. */
export type InsiderMark = { sets: string[]; day: string; part?: { day: string; after: string } };
/** A year of dealing, and the quarter that is still being filled. */
export const SETS_KEPT = 4;

/** The newest archive still to be read, or null when only days remain; and the mark once that is done. */
export function nextInsiderWork(sets: readonly InsiderSet[], mark: InsiderMark | null): { set: InsiderSet | null; next: InsiderMark } {
  const kept = sets.slice(0, SETS_KEPT), set = kept.find((s) => !mark?.sets.includes(s.quarter)) ?? null;
  if (kept.length === 0) throw new Error("the page of insider archives lists none");
  if (!set) return { set, next: mark! };
  const read = [...(mark?.sets ?? []), set.quarter];
  return { set, next: mark && mark.day >= set.end ? { ...mark, sets: read } : { sets: read, day: set.end } };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** "31-JUL-2026" */
function isoDay(text: string): string | null {
  const [, day, month, year] = /^(\d{2})-([A-Z]{3})-(\d{4})$/.exec(text) ?? [];
  const at = MONTHS.indexOf(month);
  return at < 0 ? null : `${year}-${String(at + 1).padStart(2, "0")}-${day}`;
}

/** Rows of a tab-separated table as named cells. The tables quote nothing. */
function* table(tsv: string, names: readonly string[]): Generator<string[]> {
  const end = tsv.indexOf("\n"), head = tsv.slice(0, end).trim().split("\t"), at = names.map((n) => head.indexOf(n));
  if (at.some((i) => i < 0)) throw new Error("the insider table has other columns");
  for (let from = end + 1; from < tsv.length;) {
    const stop = tsv.indexOf("\n", from), line = tsv.slice(from, stop < 0 ? undefined : stop).replace(/\r$/, "");
    from = stop < 0 ? tsv.length : stop + 1;
    if (line) { const cells = line.split("\t"); yield at.map((i) => cells[i] ?? ""); }
  }
}

export type InsiderTables = { submissions: string; owners: string; deals: string };
/** Every purchase and sale in a quarter's archive by insiders of our companies. */
export function parseInsiderSet({ submissions, owners, deals }: InsiderTables, ours: ReadonlySet<number>): InsiderTrade[] {
  const forms = new Map<string, Form>();
  for (const [accession, filedOn, type, issuer, plan] of table(submissions, ["ACCESSION_NUMBER", "FILING_DATE", "DOCUMENT_TYPE", "ISSUERCIK", "AFF10B5ONE"])) {
    const filed = isoDay(filedOn), cik = Number(issuer);
    if (type === "4" && filed && ours.has(cik)) forms.set(accession, { accession, cik, filed, name: "", role: null, planned: plan ? isYes(plan) : null, deals: [] });
  }
  for (const [accession, name, relation, title] of table(owners, ["ACCESSION_NUMBER", "RPTOWNERNAME", "RPTOWNER_RELATIONSHIP", "RPTOWNER_TITLE"])) {
    const form = forms.get(accession);
    // A form filed jointly names several; the first is the one who signs for the rest.
    if (form && !form.name) forms.set(accession, { ...form, name: personName(name), role: roleOf({ director: /Director/.test(relation), officer: /Officer/.test(relation), large: /TenPercentOwner/.test(relation), title }) });
  }
  for (const [accession, tradedOn, code, shares, price, held, ownership] of table(deals, ["ACCESSION_NUMBER", "TRANS_DATE", "TRANS_CODE", "TRANS_SHARES", "TRANS_PRICEPERSHARE", "SHRS_OWND_FOLWNG_TRANS", "DIRECT_INDIRECT_OWNERSHIP"])) {
    const form = KINDS[code] ? forms.get(accession) : undefined, traded = isoDay(tradedOn);
    if (form && traded && Number(shares) > 0) form.deals.push({ traded, code, shares: Number(shares), price: Number(price) || null, held: held ? Number(held) : null, direct: ownership !== "I" });
  }
  return [...forms.values()].filter((f) => f.name).flatMap(linesOf);
}

// ---------------------------------------------------------------------------
// Mistyped prices
// ---------------------------------------------------------------------------

/** A form has given $40 million a share, and another the whole value as the price. Real prices move less than this between the deals compared. */
const MOST_APART = 5;
const FEW_DEALS = 3;
const isNear = (a: number, b: number): boolean => a / b <= MOST_APART && b / a <= MOST_APART;
function median(values: number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length < FEW_DEALS ? null : sorted[Math.floor(sorted.length / 2)];
}

/** Takes out the price of a deal that fits neither the company's own share price nor its other insiders' deals. The deal stays. */
export function withoutMistypedPrices(trades: readonly InsiderTrade[], lastPrice: ReadonlyMap<number, number>): InsiderTrade[] {
  const prices = new Map<number, number[]>();
  for (const { cik, price } of trades) if (price) prices.set(cik, [...(prices.get(cik) ?? []), price]);
  const usual = new Map([...prices].map(([cik, list]) => [cik, median(list)]));
  return trades.map((t) => {
    const known = [lastPrice.get(t.cik), usual.get(t.cik)].filter((p): p is number => !!p);
    return t.price === null || (known.length > 0 && known.some((p) => isNear(t.price!, p))) ? t : { ...t, price: null, value: null };
  });
}
