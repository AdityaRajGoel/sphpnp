/** A US company's reports and announcements, from the SEC's list of its filings. Pure; sync-sec does the network. */
export type SecFiling = { form: string; date: string; /** What an 8-K is about, as the form numbers it: "2.02". */ items: string[]; url: string };

export const TICKERS_URL = "https://www.sec.gov/files/company_tickers_exchange.json";
export const filingsUrl = (cik: number): string => `https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`;

/** Reports, announcements, meeting papers, offers and stakes above 5% taken to influence the company. Not the daily flow of insider forms and funding notes. */
const KEPT = /^(?:10-K|10-Q|8-K|20-F|40-F|6-K|DEF 14A|S-1|S-4|F-1|F-4|SC TO-T|SCHEDULE 13D|SC 13D)(?:\/A)?$/;
export const YEARLY = /^(?:10-K|20-F|40-F)$/;
export const MEETING = "DEF 14A";
const NEWEST = 30;
const YEARLY_KEPT = 10;
/** Foreign companies file one for every notice at home, share buybacks included: some send hundreds a year. */
const NOTICE = /^6-K/, NOTICES_KEPT = 8;

/** Ticker to company number. */
export function companyNumbers(json: unknown): Map<string, number> {
  const table = json as { fields?: unknown; data?: unknown } | null;
  if (!Array.isArray(table?.fields) || !Array.isArray(table.data)) return new Map();
  const [cik, ticker] = [table.fields.indexOf("cik"), table.fields.indexOf("ticker")];
  return new Map((table.data as unknown[][]).flatMap((row) => (typeof row[cik] === "number" && typeof row[ticker] === "string" ? [[row[ticker], row[cik]] as [string, number]] : [])));
}

/** The newest filings worth reading, and the yearly reports behind them, newest first. */
export function parseFilings(json: unknown, cik: number): SecFiling[] {
  const recent = (json as { filings?: { recent?: Record<string, unknown[]> } } | null)?.filings?.recent;
  if (!Array.isArray(recent?.form)) return [];
  const at = (column: string, i: number): string => { const value = recent[column]?.[i]; return typeof value === "string" ? value : ""; };
  const kept = recent.form.flatMap((form, i): SecFiling[] => {
    const number = at("accessionNumber", i).replace(/-/g, ""), date = at("filingDate", i);
    if (typeof form !== "string" || !KEPT.test(form) || !/^\d+$/.test(number) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    return [{ form, date, items: at("items", i).split(",").filter(Boolean), url: `https://www.sec.gov/Archives/edgar/data/${cik}/${number}/${encodeURIComponent(at("primaryDocument", i))}` }];
  });
  const notices = new Set(kept.filter((f) => NOTICE.test(f.form)).slice(NOTICES_KEPT)), worth = kept.filter((f) => !notices.has(f));
  const newest = worth.slice(0, NEWEST), older = worth.slice(NEWEST), yearly = older.filter((f) => YEARLY.test(f.form)).slice(0, YEARLY_KEPT);
  // The yearly meeting's papers hold the pay table, and a busy company files thirty notices before the next.
  const papers = newest.some((f) => f.form === MEETING) ? undefined : older.find((f) => f.form === MEETING);
  return [...newest, ...older.filter((f) => f === papers || yearly.includes(f))];
}

/** One or two companies whose report cannot be read are not the SEC turning us away. */
const FEW = 5;
/** Mostly refusals is the SEC asking us to stop. */
export const isTurnedAway = (written: number, asked: number): boolean => asked > FEW && written < asked / 2;
