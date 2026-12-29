// What the US regulator holds on the companies under /global-markets, into sec_companies: every US
// company, and those listed elsewhere that also report to it (sec-foreign.ts).
//
//   {}                      the filings of the companies looked at longest ago, until all are a week fresh
//   {"step":"accounts"}     every US company's yearly accounts back to 2008, in one go
//   {"step":"sales"}        what each new yearly report says about sales by product, segment and region,
//                           its largest customers, orders in hand, research, and the debt that falls due
//   {"step":"holders"}      companies and funds that hold crypto, and large investors' quarterly forms, into market_reports
//   {"step":"funds"}        what each US-listed fund reports holding, and the money in and out, into market_reports
//
// The SEC asks automated readers to name themselves with a contact address and to stay under ten
// requests a second (sec.gov/os/accessing-edgar-data): SEC_USER_AGENT holds "Name address", and
// this makes about five. Protected by SYNC_SECRET; writes use the service-role key.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SyncObservation } from "../_shared/observation.ts";
import { readJsonObject } from "../_shared/request-body.ts";
import { allNumbers, FIRST_YEAR, frameUrls, longRecords, parseFrame, type Frame, type Listed } from "../_shared/sec-accounts.ts";
import { holderUrls, MIN_HOLDERS, parseHolders, plainName, recentQuarters, type CryptoConcept } from "../_shared/crypto-reports.ts";
import { collectFunds, type FundReader, type Marks } from "../_shared/fund-collect.ts";
import { INVESTORS, loadInvestor, tickersByName } from "../_shared/investors.ts";
import { companyNumbers, filingsUrl, parseFilings, TICKERS_URL } from "../_shared/sec-filings.ts";
import { foreignCandidates, isTheSameCompany } from "../_shared/sec-foreign.ts";
import { reportFacts } from "../_shared/sec-facts.ts";
import { reportFiles, salesDue, salesSplit } from "../_shared/sec-sales.ts";
import { allPages, store, type Db, type Outcome } from "../_shared/sync-store.ts";

const TABLE = "sec_companies";
const AT_ONCE = 4;
/** Each of the four waits this long from one request to the next: about five a second between them. */
const PACE_MS = 800;
const TIMEOUT_MS = 30_000;
const START_LENGTH = 3000;
const FILINGS_PER_RUN = 160;
/** Reports run to 40 MB and a function has ten seconds of processor time, so few at a time. */
const REPORTS_PER_RUN = 60;
const REPORTS_AT_ONCE = 2;
/** Stored this many at a time, so a run that is cut short keeps what it has read. */
const REPORTS_PER_SAVE = 12;
const FILINGS_FRESH_MS = 6 * 86_400_000;
/** More missing answers than this and the record would have holes: keep what is stored. */
const MAX_FAILED_FRAMES = 5;

type Held = { symbol: string; annual: Listed["annual"] | null };

const ask = (url: string): Promise<Response> => fetch(url, { headers: { "User-Agent": Deno.env.get("SEC_USER_AGENT") ?? "" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
async function readText(url: string): Promise<{ status: number; text: string | null }> {
  const res = await ask(url);
  if (!res.ok) { await res.body?.cancel(); return { status: res.status, text: null }; }
  return { status: res.status, text: await res.text() };
}

/** The first characters of a file. The SEC has no partial answers, so the rest is turned away as it comes. */
async function readStart(url: string): Promise<string> {
  const res = await ask(url);
  if (!res.ok || !res.body) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  let start = "";
  // Leaving the loop cancels the download.
  for await (const piece of res.body.pipeThrough(new TextDecoderStream())) { start += piece; if (start.length >= START_LENGTH) break; }
  return start;
}

async function read(url: string): Promise<{ status: number; body: unknown }> {
  const { status, text } = await readText(url);
  return { status, body: text === null ? null : JSON.parse(text) };
}

/** Runs the work a few at a time, each worker pausing so that the site is asked at a steady pace. */
async function paced<T>(items: readonly T[], work: (item: T) => Promise<void>, atOnce = AT_ONCE): Promise<void> {
  const queue = items.values();
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (const item of queue) {
      const next = Date.now() + PACE_MS;
      await work(item);
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, next - Date.now())));
    }
  }));
}

/** The US companies on the site that file with the SEC, with the accounts already held. */
async function filers(db: Db): Promise<Map<string, Listed>> {
  const [held, tickers] = await Promise.all([
    allPages<Held>((from, to) => db.from("world_instruments").select("symbol,annual:company->annual").eq("market", "us").order("symbol").range(from, to)),
    read(TICKERS_URL),
  ]);
  const numbers = companyNumbers(tickers.body);
  if (numbers.size === 0) throw new Error(`the SEC's company list answered ${tickers.status}`);
  return new Map(held.flatMap(({ symbol, annual }): [string, Listed][] => { const cik = numbers.get(symbol); return cik ? [[symbol, { cik, annual: annual ?? [] }]] : []; }));
}

async function syncAccounts(db: Db, observation: SyncObservation): Promise<Outcome> {
  const companies = await filers(db);
  const wanted = new Set([...companies.values()].flatMap((c) => allNumbers(c.cik)));
  const frames: Frame[] = [];
  const failed: string[] = [];
  await paced(frameUrls(FIRST_YEAR, new Date().getUTCFullYear()), async ({ tag, url }) => {
    const { status, body } = await read(url).catch(() => ({ status: 0, body: null }));
    // 404: nobody used that concept in that year.
    if (body) frames.push(parseFrame(tag, body, wanted));
    else if (status !== 404) failed.push(url.slice(-50));
  });
  if (failed.length > MAX_FAILED_FRAMES || frames.length === 0) return { written: 0, failed, blocked: true };
  const stamp = new Date().toISOString();
  const rows = longRecords(frames, companies).map(({ symbol, years }) => ({ symbol, cik: companies.get(symbol)!.cik, years, years_at: stamp }));
  const errors = await store(db, TABLE, rows, "symbol", observation);
  return { written: rows.length, failed: [...failed, ...errors], blocked: errors.length > 0 };
}

/** A company whose filings to read. `market` is set for one found by its name, which its filings must confirm. */
type Filer = { cik: number; market?: string };
/** Companies listed outside the US whose name is on the regulator's list. */
async function foreignFilers(db: Db): Promise<[string, Filer][]> {
  const [list, companies] = await Promise.all([
    read(TICKERS_URL),
    allPages<{ symbol: string; market: string; name: string }>((from, to) => db.from("world_instruments").select("symbol,market,name").neq("market", "us").not("company", "is", null).order("symbol").range(from, to)),
  ]);
  return foreignCandidates(companies, list.body).map(({ symbol, market, cik }) => [symbol, { cik, market }]);
}

async function syncFilings(db: Db, observation: SyncObservation): Promise<Outcome> {
  const [american, foreign, stored] = await Promise.all([
    filers(db),
    foreignFilers(db),
    allPages<{ symbol: string; filings_at: string | null }>((from, to) => db.from(TABLE).select("symbol,filings_at").order("symbol").range(from, to)),
  ]);
  const companies = new Map<string, Filer>([...foreign, ...american]);
  const at = new Map(stored.map((r) => [r.symbol, Date.parse(r.filings_at ?? "") || 0]));
  const due = [...companies].filter(([symbol]) => Date.now() - (at.get(symbol) ?? 0) > FILINGS_FRESH_MS).sort(([a], [b]) => (at.get(a) ?? 0) - (at.get(b) ?? 0));
  if (due.length === 0) return { written: 0, failed: [], wrapped: true };
  const rows: object[] = [];
  const failed: string[] = [];
  const stamp = new Date().toISOString();
  const batch = due.slice(0, FILINGS_PER_RUN);
  await paced(batch, async ([symbol, { cik, market }]) => {
    const { body } = await read(filingsUrl(cik)).catch(() => ({ body: null }));
    const isOurs = market === undefined || isTheSameCompany(body, market, stamp.slice(0, 10));
    if (body) rows.push({ symbol, cik, filings: isOurs ? parseFilings(body, cik) : [], filings_at: stamp });
    else failed.push(symbol);
  });
  const errors = await store(db, TABLE, rows, "symbol", observation);
  // Mostly refusals is the SEC asking us to stop, not companies without filings.
  return { written: rows.length, failed: [...errors, ...failed], wrapped: due.length <= batch.length, blocked: errors.length > 0 || rows.length < batch.length / 2 };
}

type HeldFilings = Parameters<typeof salesDue>[0][number];
async function readReports(batch: ReturnType<typeof salesDue>): Promise<{ rows: object[]; failed: string[] }> {
  const rows: object[] = [];
  const failed: string[] = [];
  const stamp = new Date().toISOString();
  await paced(batch, async ({ symbol, cik, report }) => {
    const row = { symbol, cik, sales_from: report, sales_at: stamp };
    const files = reportFiles(report);
    if (!files) { rows.push({ ...row, sales: null, facts: null }); return; }
    const data = await readText(files.data).catch(() => ({ status: 0, text: null }));
    // 404: a report filed without tagged data has no split to read, now or later.
    if (data.status === 404) { rows.push({ ...row, sales: null, facts: null }); return; }
    const names = await read(files.names).catch(() => ({ status: 0, body: null }));
    if (data.text === null || (!names.body && names.status !== 404)) { failed.push(symbol); return; }
    rows.push({ ...row, sales: salesSplit(data.text, names.body), facts: reportFacts(data.text, names.body) });
  }, REPORTS_AT_ONCE);
  return { rows, failed };
}

async function syncSales(db: Db, observation: SyncObservation): Promise<Outcome> {
  const held = await allPages<HeldFilings>((from, to) => db.from(TABLE).select("symbol,cik,filings,sales_from").order("symbol").range(from, to));
  const due = salesDue(held), batch = due.slice(0, REPORTS_PER_RUN);
  const errors: string[] = [], failed: string[] = [];
  let written = 0;
  for (let i = 0; i < batch.length; i += REPORTS_PER_SAVE) {
    const group = await readReports(batch.slice(i, i + REPORTS_PER_SAVE));
    errors.push(...await store(db, TABLE, group.rows, "symbol", observation));
    failed.push(...group.failed);
    written += group.rows.length;
  }
  return { written, failed: [...errors, ...failed], wrapped: due.length <= batch.length, blocked: errors.length > 0 || written < batch.length / 2 };
}

const REPORTS = "market_reports";
type Report = { key: string; data: object; source: "sec"; as_of: string; fetched_at: string };
const reportRow = (key: string, data: object, asOf: string): Report => ({ key, data, source: "sec", as_of: asOf, fetched_at: new Date().toISOString() });

/** The newest quarter most filers have reported on. Throws rather than store a list cut short by a refusal. */
async function cryptoHolders(tickers: ReadonlyMap<number, string>): Promise<Report> {
  for (const { year, quarter } of recentQuarters(new Date())) {
    const answers: Partial<Record<CryptoConcept, unknown>> = {};
    for (const [concept, url] of Object.entries(holderUrls(year, quarter)) as [CryptoConcept, string][]) {
      const { status, body } = await read(url);
      // 404: nobody has reported that concept for the quarter yet.
      if (!body && status !== 404) throw new Error(`HTTP ${status}`);
      answers[concept] = body;
      await new Promise((resolve) => setTimeout(resolve, PACE_MS / AT_ONCE));
    }
    const holders = parseHolders(answers, tickers);
    if (holders && holders.companies.length + holders.funds.length >= MIN_HOLDERS) return reportRow("crypto-holders", holders, holders.quarter);
  }
  throw new Error("no quarter with enough filers");
}

async function syncHolders(db: Db, observation: SyncObservation): Promise<Outcome> {
  const [list, held] = await Promise.all([
    read(TICKERS_URL),
    allPages<{ key: string; accession: string | null }>((from, to) => db.from(REPORTS).select("key,accession:data->>accession").like("key", "investor:%").order("key").range(from, to)),
  ]);
  if (!list.body) throw new Error(`the SEC's company list answered ${list.status}`);
  const byName = tickersByName(list.body);
  const byNumber = new Map([...companyNumbers(list.body)].reverse().map(([ticker, cik]) => [cik, ticker]));
  const accessions = new Map(held.map((h) => [h.key, h.accession]));
  const rows: Report[] = [];
  const failed: string[] = [];
  const attempt = async (name: string, load: () => Promise<Report | null>) => {
    try { const row = await load(); if (row) rows.push(row); } catch (err) { console.warn(`${name}:`, err instanceof Error ? err.message : String(err)); failed.push(name); observation.recordFailure(name, 1); }
  };
  await attempt("crypto holders", () => cryptoHolders(byNumber));
  await paced(INVESTORS, (investor) => attempt(investor.slug, async () => {
    const key = `investor:${investor.slug}`;
    const report = await loadInvestor(investor, accessions.get(key) ?? null, reader, byName, plainName);
    return report && reportRow(key, report, report.quarter);
  }), REPORTS_AT_ONCE);
  const errors = await store(db, REPORTS, rows, "key", observation);
  return { written: rows.length, failed: [...errors, ...failed], blocked: errors.length > 0 || failed.length > INVESTORS.length / 2 };
}

/** Throwing readers, for work that stops at the first refusal. */
const reader: FundReader = {
  json: async (url) => { const { status, body } = await read(url); if (!body) throw new Error(`HTTP ${status}`); return body; },
  text: async (url) => { const { status, text } = await readText(url); if (text === null) throw new Error(`HTTP ${status}`); return text; },
  start: readStart,
  paced: (items, work) => paced(items, work),
};

const FUNDS_READ = "fund-reports-read";
async function syncFunds(db: Db, observation: SyncObservation): Promise<Outcome> {
  const [funds, progress] = await Promise.all([
    allPages<{ symbol: string }>((from, to) => db.from("world_instruments").select("symbol").not("extra->fund", "is", null).order("symbol").range(from, to)),
    allPages<{ data: { marks: Marks } }>((from, to) => db.from(REPORTS).select("data").eq("key", FUNDS_READ).order("key").range(from, to)),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  return collectFunds({
    symbols: funds.map((f) => f.symbol), marks: progress[0]?.data.marks ?? {}, read: reader,
    save: (reports, marks) => store(db, REPORTS, [...reports.map(({ symbol, report }) => reportRow(`fund:${symbol}`, report, report.date)), reportRow(FUNDS_READ, { marks }, today)], "key", observation),
  });
}

const STEPS: Record<string, (db: Db, observation: SyncObservation) => Promise<Outcome>> = {
  filings: syncFilings, accounts: syncAccounts, sales: syncSales, holders: syncHolders, funds: syncFunds,
};
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return reply({ error: "Unauthorized" }, 401);
  if (!Deno.env.get("SEC_USER_AGENT")) return reply({ error: "SEC_USER_AGENT is not set" }, 503);
  const asked = (await readJsonObject<{ step: unknown }>(req)).step ?? "filings";
  const step = typeof asked === "string" && Object.hasOwn(STEPS, asked) ? asked : null;
  if (!step) return reply({ error: "Unknown step" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const observation = new SyncObservation(db, `sec-${step}`);
  await observation.open({ step });
  try {
    const { written, failed, wrapped, blocked } = await STEPS[step](db, observation);
    await observation.close({ status: blocked ? "failed" : "ok", detail: { written, failed: failed.slice(0, 60), wrapped }, error: blocked ? failed.slice(0, 5).join("; ") : undefined });
    return reply({ ok: !blocked, step, written, wrapped: wrapped ?? true, failed: failed.slice(0, 60) }, blocked ? 502 : 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`sync-sec ${step}:`, message);
    await observation.close({ status: "failed", error: message });
    return reply({ ok: false, step, error: message }, 500);
  }
});
