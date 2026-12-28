/**
 * What large investors reported holding in the US, from the quarterly form 13F they file with the
 * SEC (public domain). A form lists US-listed shares and options only, up to 45 days after the
 * quarter ends, and says nothing of cash, bonds, foreign shares or bets against a share.
 */
// Not listed: Norges Bank, whose forms are empty because it asks the SEC to keep its holdings confidential.
export type Investor = { slug: string; name: string; cik: number; about: string };
export const INVESTORS: Investor[] = [
  { slug: "berkshire-hathaway", name: "Berkshire Hathaway", cik: 1067983, about: "The insurance, railway and energy group built by Warren Buffett, run from Omaha." },
  { slug: "bridgewater", name: "Bridgewater Associates", cik: 1350694, about: "A hedge fund firm in Connecticut, founded by Ray Dalio." },
  { slug: "renaissance-technologies", name: "Renaissance Technologies", cik: 1037389, about: "A hedge fund firm that trades by computer model, founded by Jim Simons." },
  { slug: "gates-foundation-trust", name: "Gates Foundation Trust", cik: 1166559, about: "The trust that invests the Gates Foundation's money." },
  { slug: "soros", name: "Soros Fund Management", cik: 1029160, about: "The firm that manages the money of George Soros and his foundations." },
  { slug: "duquesne", name: "Duquesne Family Office", cik: 1536411, about: "The family office of Stanley Druckenmiller." },
  { slug: "tiger-global", name: "Tiger Global Management", cik: 1167483, about: "A New York firm known for technology shares, also an investor in Indian start-ups." },
  { slug: "coatue", name: "Coatue Management", cik: 1135730, about: "A New York hedge fund firm known for technology shares." },
  { slug: "viking-global", name: "Viking Global Investors", cik: 1103804, about: "A hedge fund firm in Connecticut." },
  { slug: "lone-pine", name: "Lone Pine Capital", cik: 1061165, about: "A hedge fund firm in Connecticut." },
  { slug: "appaloosa", name: "Appaloosa", cik: 1656456, about: "The hedge fund firm of David Tepper." },
  { slug: "third-point", name: "Third Point", cik: 1040273, about: "The hedge fund firm of Daniel Loeb." },
  { slug: "elliott", name: "Elliott Investment Management", cik: 1791786, about: "A hedge fund firm known for pressing companies to change." },
  { slug: "icahn", name: "Carl Icahn", cik: 921669, about: "The investor's own form, most of it his holding company, Icahn Enterprises." },
  { slug: "baupost", name: "Baupost Group", cik: 1061768, about: "The Boston firm of Seth Klarman." },
  { slug: "fairfax", name: "Fairfax Financial", cik: 915191, about: "Prem Watsa's insurance group in Toronto, which also owns Indian businesses through Fairfax India." },
  { slug: "himalaya", name: "Himalaya Capital", cik: 1709323, about: "The firm of Li Lu." },
  { slug: "akre", name: "Akre Capital Management", cik: 1112520, about: "A firm in Virginia that holds a small number of companies." },
];
export const investorAt = (slug: string | undefined): Investor | null => INVESTORS.find((i) => i.slug === slug) ?? null;

const HOLDINGS_KEPT = 50;
const MOVES_KEPT = 10;

export type FormRef = { quarter: string; filed: string; accession: string };
type Position = { issuer: string; kind: string; value: number; shares: number };
export type Holding = { name: string; symbol: string | null; kind: string; value: number; shares: number; /** Percent more or fewer shares than a quarter before; null when new. */ change: number | null; isNew: boolean };
export type InvestorReport = {
  quarter: string; filed: string; accession: string; before: string | null;
  /** Shares only, in dollars; options are counted apart because the form gives the shares behind them, not what they cost. */
  value: number; valueBefore: number | null; count: number; options: number;
  holdings: Holding[];
  bought: Holding[];
  sold: { name: string; symbol: string | null; valueBefore: number }[];
};

/** The newest original form of each of the last two quarters an investor reported on. */
export function newestForms(submissions: unknown): FormRef[] {
  const recent = (submissions as { filings?: { recent?: Record<string, string[]> } } | null)?.filings?.recent;
  const forms = (recent?.form ?? []).flatMap((form, i): FormRef[] => (form === "13F-HR" ? [{ quarter: recent!.reportDate[i], filed: recent!.filingDate[i], accession: recent!.accessionNumber[i] }] : []));
  return [...new Map([...forms].reverse().map((f) => [f.quarter, f])).values()].sort((a, b) => b.quarter.localeCompare(a.quarter)).slice(0, 2);
}

export const formFolder = (cik: number, accession: string): string => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}`;
/** The table is the folder's one XML file that is not the cover page; investors name it as they like. */
export function tableFile(folder: unknown): string | null {
  const items = (folder as { directory?: { item?: { name?: unknown }[] } } | null)?.directory?.item ?? [];
  return items.map((i) => String(i.name ?? "")).find((name) => /\.xml$/i.test(name) && !/primary_doc/i.test(name)) ?? null;
}

const decode = (text: string) => text.replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const field = (block: string, tag: string): string => decode(new RegExp(`<(?:\\w+:)?${tag}>\\s*([^<]*?)\\s*</`).exec(block)?.[1] ?? "");

const THOUSAND = 1000;
/** The form has asked for whole dollars since 2023, and some still write thousands: then most shares seem to cost cents. */
function inDollars(positions: Map<string, Position>): Map<string, Position> {
  const prices = [...positions.values()].map((p) => p.value / p.shares).sort((a, b) => a - b);
  if (prices.length === 0 || prices[Math.floor(prices.length / 2)] >= 1) return positions;
  return new Map([...positions].map(([key, p]) => [key, { ...p, value: p.value * THOUSAND }]));
}

/** Shares by security, with the several lines one manager may give a security added up. The security number only joins lines and is not kept. */
export function parseTable(xml: string): { positions: Map<string, Position>; options: number } {
  const positions = new Map<string, Position>();
  let options = 0;
  for (const [, block] of xml.matchAll(/<(?:\w+:)?infoTable>([\s\S]*?)<\/(?:\w+:)?infoTable>/g)) {
    if (field(block, "putCall")) { options += 1; continue; }
    const [key, value, shares] = [field(block, "cusip").toUpperCase(), Number(field(block, "value")), Number(field(block, "sshPrnamt"))];
    // A line of zeros is how a form says its holdings are being kept confidential.
    if (!key || !(value > 0) || !(shares > 0) || field(block, "sshPrnamtType") === "PRN") continue;
    const held = positions.get(key);
    positions.set(key, { issuer: field(block, "nameOfIssuer"), kind: field(block, "titleOfClass"), value: (held?.value ?? 0) + value, shares: (held?.shares ?? 0) + shares });
  }
  return { positions: inDollars(positions), options };
}

const WORDS: Record<string, string> = {
  HLDGS: "HOLDINGS", HLDG: "HOLDINGS", HLDNGS: "HOLDINGS", HOLDING: "HOLDINGS", INTL: "INTERNATIONAL", FINL: "FINANCIAL", TECHNOLOGIES: "TECHNOLOGY", TECH: "TECHNOLOGY", PETE: "PETROLEUM", AMER: "AMERICA", MTRS: "MOTORS",
  PHARMACEUTICALS: "PHARMA", COS: "COMPANIES", SVCS: "SERVICES", COMMUNICATIONS: "COMMUNICATION", MGMT: "MANAGEMENT", ENTMT: "ENTERTAINMENT", SYS: "SYSTEMS", HEALTHCARE: "HEALTH", NATL: "NATIONAL", MATLS: "MATERIALS", LABS: "LABORATORIES",
  AIRLS: "AIRLINES", PAC: "PACIFIC", RY: "RAILWAY", RLTY: "REALTY", INSTRS: "INSTRUMENTS", ELEC: "ELECTRIC", PWR: "POWER", INDS: "INDUSTRIES", GEN: "GENERAL", BK: "BANK", STR: "STREET", LTG: "LIGHTING", MNG: "MINING", APT: "APARTMENT", CMNTYS: "COMMUNITIES", SIRIUSXM: "SIRIUS XM", OREILLY: "O REILLY",
};
const DROPPED = new Set(["INC", "INCORPORATED", "CORP", "CORPORATION", "CO", "COMPANY", "LTD", "LIMITED", "PLC", "PL", "PUBLIC", "LLC", "LP", "NV", "SA", "AG", "SE", "THE", "OF", "NEW", "DEL", "DE", "CL", "CLASS", "COM", "TRUST", "TR", "ADR", "SPONSORED", "MD", "NY", "CALIF", "AND", "GROUP", "GRP", "FORMERLY"]);
/** The forms print a name's first 28 letters or so. A start this short could be anyone's. */
const SHORTEST_START = 12;
const CUT_AT = 26;
/** What can be left of INC, CORPORATION, LTD, PLC or DEL where a name was cut off. */
const CUT_ENDING = /\s+(I|IN|INCO\w*|C|CO|COR|CORPO\w*|L|LT|P|PL|D|DE)$/i;

/** One spelling for "OCCIDENTAL PETE CORP" and "Occidental Petroleum Corp /DE/". */
export function nameKey(name: string): string {
  const plain = name.toUpperCase().replace(/\/[A-Z]+\/?$/, "").replace(/\.COM\b/g, "").replace(/[.'’]/g, "").replace(/\+/g, " PLUS ").replace(/[^A-Z0-9]+/g, " ").trim();
  // "L P" is one word said letter by letter, and so is the start of "D R HORTON".
  const joined = plain.replace(/\b([A-Z]) (?=[A-Z]\b)/g, "$1");
  return joined.split(" ").map((w) => WORDS[w] ?? w).filter((w) => !DROPPED.has(w)).join(" ");
}
const inAnyOrder = (key: string): string => key.split(" ").sort().join(" ");

export type Tickers = { exact: ReadonlyMap<string, string>; starts: readonly [string, string][] };
/** The SEC's list of companies, largest first, as tickers by name. */
export function tickersByName(json: unknown): Tickers {
  const { fields, data } = (json ?? {}) as { fields?: string[]; data?: unknown[][] };
  const [name, ticker] = [fields?.indexOf("name") ?? -1, fields?.indexOf("ticker") ?? -1];
  const byKey = new Map<string, string>();
  if (name >= 0 && ticker >= 0) for (const row of data ?? []) { const key = nameKey(String(row[name])); if (key && !byKey.has(key)) byKey.set(key, String(row[ticker])); }
  return { exact: new Map([...byKey].reverse().map(([key, value]) => [inAnyOrder(key), value])), starts: [...byKey] };
}

/** The company a form means, by its whole name or, where the form cut it short, by a start only one company has. */
export function tickerOf(issuer: string, { exact, starts }: Tickers): string | null {
  const key = nameKey(issuer);
  // "AIR PRODUCTS AND CHEMICALS I": what is left of a cut-off "INC" is no part of the name.
  const uncut = issuer.length >= CUT_AT ? nameKey(issuer.replace(CUT_ENDING, "")) : key;
  const whole = exact.get(inAnyOrder(key)) ?? exact.get(inAnyOrder(uncut));
  if (whole) return whole;
  if (key.length < SHORTEST_START || !key.includes(" ")) return null;
  const found = starts.filter(([name]) => name.startsWith(key));
  return found.length === 1 ? found[0][1] : null;
}

/** How many times over a share was split between two quarters, read off the price a form implies: 10 when ten times the shares are each worth a tenth. */
function splitBetween(now: Position, before: Position): number {
  if (!now.shares || !before.shares || !now.value || !before.value) return 1;
  const cheaper = before.value / before.shares / (now.value / now.shares);
  const more = now.shares / before.shares;
  const times = Math.round(cheaper);
  return times >= 2 && Math.abs(cheaper / times - 1) < 0.25 && more >= times * 0.75 ? times : 1;
}

/** This quarter's form beside the one before it. */
export function investorReport(form: FormRef, table: ReturnType<typeof parseTable>, earlier: { form: FormRef; table: ReturnType<typeof parseTable> } | null, tickers: Tickers, display: (issuer: string) => string): InvestorReport | null {
  if (table.positions.size === 0) return null;
  const then = earlier?.table.positions ?? null;
  const symbolOf = (p: Position) => tickerOf(p.issuer, tickers);
  const holdings = [...table.positions].map(([key, p]): Holding => {
    const before = then?.get(key);
    const change = before?.shares ? (p.shares / (before.shares * splitBetween(p, before)) - 1) * 100 : null;
    return { name: display(p.issuer), symbol: symbolOf(p), kind: p.kind, value: p.value, shares: p.shares, change: change === null ? null : Number(change.toFixed(1)), isNew: !!then && !before };
  }).sort((a, b) => b.value - a.value);
  const total = (positions: Iterable<Position>) => [...positions].reduce((sum, p) => sum + p.value, 0);
  return {
    quarter: form.quarter, filed: form.filed, accession: form.accession, before: earlier?.form.quarter ?? null,
    value: total(table.positions.values()), valueBefore: then ? total(then.values()) : null, count: table.positions.size, options: table.options,
    holdings: holdings.slice(0, HOLDINGS_KEPT),
    bought: holdings.filter((h) => h.isNew).slice(0, MOVES_KEPT),
    sold: then ? [...then].filter(([key]) => !table.positions.has(key)).sort((a, b) => b[1].value - a[1].value).slice(0, MOVES_KEPT).map(([, p]) => ({ name: display(p.issuer), symbol: symbolOf(p), valueBefore: p.value })) : [],
  };
}

export type Reader = { json: (url: string) => Promise<unknown>; text: (url: string) => Promise<string> };
/** An investor's newest report, or null when the one stored is still the newest. Throws when the SEC does not answer. */
export async function loadInvestor({ cik }: Investor, held: string | null, read: Reader, tickers: Tickers, display: (issuer: string) => string): Promise<InvestorReport | null> {
  const forms = newestForms(await read.json(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`));
  if (forms.length === 0) throw new Error("no form 13F found");
  if (forms[0].accession === held) return null;
  const tables = [];
  for (const form of forms) {
    const folder = formFolder(cik, form.accession);
    const file = tableFile(await read.json(`${folder}/index.json`));
    if (!file) throw new Error("no table in the form's folder");
    tables.push({ form, table: parseTable(await read.text(`${folder}/${file}`)) });
  }
  const report = investorReport(forms[0], tables[0].table, tables[1] ?? null, tickers, display);
  if (!report) throw new Error("the newest form lists no shares");
  return report;
}
