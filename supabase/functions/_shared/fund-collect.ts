/** Goes through the filers of US-listed funds for each fund's newest report of its holdings (sync-sec, step "funds"). The reading is in fund-filings.ts. */
import { fundFilers, fundFileUrl, fundFiling, fundReports, markOf, seriesIn, type FilingRef, type FundFiling, type FundOf } from "./fund-filings.ts";
import { companyNumbers, filingsUrl, TICKERS_URL } from "./sec-filings.ts";

const FUND_LIST_URL = "https://www.sec.gov/files/company_tickers_mf.json";
/** A report is due every quarter, two months late: the first run looks this far back. */
const FIRST_LOOK_DAYS = 130;
/** Only the first lines of a report say whose it is, and one filer has over three hundred a quarter. */
const LOOKS_PER_RUN = 400;

/** The last report looked at, by filer: `{ "36405": "2026-11-28 0000036405-26-000123" }`. */
export type Marks = Record<string, string>;
export type FundReader = {
  json: (url: string) => Promise<unknown>;
  text: (url: string) => Promise<string>;
  /** The first few thousand characters. */
  start: (url: string) => Promise<string>;
  paced: <T>(items: readonly T[], work: (item: T) => Promise<void>) => Promise<void>;
};
export type FundCollection = {
  symbols: readonly string[];
  marks: Marks;
  read: FundReader;
  /** Stores a filer's reports together with the marks that cover them; answers with the errors. */
  save: (reports: { symbol: string; report: FundFiling }[], marks: Marks) => Promise<string[]>;
};
export type Collected = { written: number; failed: string[]; wrapped: boolean; blocked: boolean };

/** The newest report of each wanted fund among some filings. A filer that is one fund names no series. */
async function newestOf(filings: readonly FilingRef[], cik: number, funds: readonly FundOf[], read: FundReader): Promise<Map<string, FilingRef>> {
  const bySeries = new Map(funds.map((f) => [f.series, f.symbol]));
  const found = new Map<string, FilingRef>();
  await read.paced(filings, async (filing) => {
    const symbol = bySeries.get(seriesIn(await read.start(fundFileUrl(cik, filing.accession))));
    const before = symbol && found.get(symbol);
    if (symbol && (!before || filing.date > before.date || (filing.date === before.date && markOf(filing) > markOf(before)))) found.set(symbol, filing);
  });
  return found;
}

function byFiler(funds: readonly FundOf[]): Map<number, FundOf[]> {
  const groups = new Map<number, FundOf[]>();
  for (const fund of funds) groups.set(fund.cik, [...(groups.get(fund.cik) ?? []), fund]);
  return groups;
}

export async function collectFunds({ symbols, marks: before, read, save }: FundCollection): Promise<Collected> {
  const [fundList, companies] = await Promise.all([read.json(FUND_LIST_URL), read.json(TICKERS_URL)]);
  const filers = byFiler(fundFilers(symbols, fundList, companyNumbers(companies)));
  const firstLook = new Date(Date.now() - FIRST_LOOK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const failed: string[] = [], errors: string[] = [];
  let marks = before, looks = LOOKS_PER_RUN, written = 0, wrapped = true;
  for (const [cik, funds] of filers) {
    if (looks <= 0) { wrapped = false; break; }
    try {
      const all = fundReports(await read.json(filingsUrl(cik)), marks[cik] ?? firstLook), filings = all.slice(0, looks);
      if (filings.length === 0) continue;
      looks -= filings.length;
      wrapped &&= filings.length === all.length;
      const reports: { symbol: string; report: FundFiling }[] = [];
      for (const [symbol, { accession }] of await newestOf(filings, cik, funds, read)) {
        const url = fundFileUrl(cik, accession), report = fundFiling(await read.text(url), accession, url);
        if (report) reports.push({ symbol, report });
        else failed.push(symbol);
      }
      // The mark goes with the reports it covers: a run cut short goes on from the last filer it finished.
      marks = { ...marks, [cik]: markOf(filings.at(-1)!) };
      errors.push(...await save(reports, marks));
      written += reports.length;
    } catch (err) {
      console.warn(`fund filer ${cik}:`, err instanceof Error ? err.message : String(err));
      failed.push(`filer ${cik}`);
    }
  }
  return { written, failed: [...errors, ...failed], wrapped, blocked: errors.length > 0 || failed.length > filers.size / 2 };
}
