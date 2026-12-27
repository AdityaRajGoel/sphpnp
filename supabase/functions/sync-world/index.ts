// The stored figures behind the instrument pages under /global-markets/<market>/<item>,
// refreshed overnight so that neither a reader nor a crawler makes us ask Yahoo for them.
//
//   {}                      company accounts, dividends and valuation: the stalest batch, until all are fresh
//   {"step":"prices"}       long-run returns, calendar years and risk for every instrument
//   {"step":"reports"}      CFTC futures positions, EIA gas storage, OECD interest rates, Fear & Greed
//
// Protected by SYNC_SECRET; writes use the service-role key. What each step stores is
// worked out in _shared/world-stats.ts, world-company.ts and world-reports.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { CURRENCIES } from "../_shared/currency-list.ts";
import { upsertWithRetry } from "../_shared/db-retry.ts";
import { EVERY_DAY_SESSIONS, inRupees, liveRates, marketRow } from "../_shared/market-board.ts";
import { INSTRUMENTS, WORLD_BANK_COUNTRIES, type Instrument } from "../_shared/market-catalog.ts";
import { SyncObservation } from "../_shared/observation.ts";
import { readJsonObject } from "../_shared/request-body.ts";
import { COMPANY_SERIES, companyFacts, parseCompany, parseQuotes, type Valuation } from "../_shared/world-company.ts";
import { chartPoints, fxSymbol, MAJOR_UNIT, type DailyPoint } from "../_shared/world-markets.ts";
import { CFTC_CONTRACTS, oecdRatesUrl, parseGasStorage, parseMood, parseOecdRates, parsePositions, positionsUrl, RATE_SERIES } from "../_shared/world-reports.ts";
import { longStats, monthCloses, type MonthCloses, type StoredStats } from "../_shared/world-stats.ts";
import { fetchTimeseries, getYahooCrumb } from "../_shared/yahoo.ts";
import { chunks, fetchCharts, YAHOO_UA } from "../_shared/yahoo-batch.ts";

const JOB = "world";
const TABLE = "world_instruments";
const NIFTY = "^NSEI";
const USD_INR = "INR=X";
/** Four Yahoo requests at a time. */
const SYMBOLS_AT_ONCE = 80;
const ROWS_PER_WRITE = 100;
const COMPANIES_PER_RUN = 24;
const COMPANIES_AT_ONCE = 4;
const PAUSE_MS = 400;
/** Accounts change once a quarter and valuations daily; three days keeps both close enough at a third of the calls. */
const COMPANY_FRESH_MS = 3 * 86_400_000;
const STATEMENT_YEARS = 6;
/** Fewer months than this is not an index's history (the Gulf indices come with one day). */
const MIN_INDEX_MONTHS = 37;
const REPORT_TIMEOUT_MS = 45_000;
const RATE_YEARS = 10;
const POSITION_WEEKS = 104;

type Db = ReturnType<typeof createClient>;
type Outcome = { written: number; failed: string[]; wrapped?: boolean; blocked?: boolean };

const identity = ({ item, market, slug }: Instrument) => ({ symbol: item.symbol, market: market.slug, slug, name: item.name });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** Upserts in batches; returns the errors, already retried. */
async function store(db: Db, table: string, rows: object[], onConflict: string, observation: SyncObservation): Promise<string[]> {
  const errors: string[] = [];
  for (const batch of chunks(rows, ROWS_PER_WRITE)) {
    const failure = await upsertWithRetry(() => db.from(table).upsert(batch as never, { onConflict }), table);
    if (failure) errors.push(`${table}: ${failure}`);
    else observation.recordWrite(table, batch.length);
  }
  return errors;
}

type Series = { raw: unknown; daily: DailyPoint[]; monthly: DailyPoint[]; currency: string | null };
async function fetchSeries(symbols: string[]): Promise<Map<string, Series>> {
  const [daily, monthly] = [await fetchCharts(symbols, "1y", "1d"), await fetchCharts(symbols, "10y", "1mo")];
  return new Map(symbols.map((symbol) => {
    const year = chartPoints(daily.get(symbol));
    return [symbol, { raw: daily.get(symbol), daily: year.points, monthly: chartPoints(monthly.get(symbol)).points, currency: year.currency }];
  }));
}

/** Each market's own index: the first listed that has a history. Bitcoin stands in for crypto's. */
function homeIndices(series: Map<string, Series>): Map<string, { symbol: string; months: MonthCloses }> {
  const homes = new Map<string, { symbol: string; months: MonthCloses }>();
  for (const { item, market } of INSTRUMENTS) {
    const listed = market.groups.find((g) => g.id === (market.slug === "crypto" ? "coins" : "indices"))?.items ?? [];
    if (homes.has(market.slug) || !listed.includes(item)) continue;
    const found = series.get(item.symbol);
    const months = found ? monthCloses(found.monthly, found.daily) : new Map<string, number>();
    if (months.size >= MIN_INDEX_MONTHS) homes.set(market.slug, { symbol: item.symbol, months });
  }
  return homes;
}

async function syncPrices(db: Db, observation: SyncObservation): Promise<Outcome> {
  const fx = await fetchSeries([...new Set(CURRENCIES.map((c) => fxSymbol(c.code)).filter((s): s is string => s !== null))]);
  const usdInr = fx.get(USD_INR);
  if (!usdInr?.daily.length) return { written: 0, failed: ["the rupee rate did not answer"], blocked: true };
  const usdInrMonths = monthCloses(usdInr.monthly, usdInr.daily);

  const anchors = await fetchSeries([NIFTY, ...INSTRUMENTS.filter(({ item, market }) => market.groups.some((g) => (g.id === "indices" || g.id === "coins") && g.items.includes(item))).map((i) => i.item.symbol)]);
  const homes = homeIndices(anchors);
  const niftySeries = anchors.get(NIFTY);
  const nifty = niftySeries?.daily.length ? { symbol: NIFTY, months: monthCloses(niftySeries.monthly, niftySeries.daily) } : null;

  /** The rate a currency is turned into rupees with, or null when it is unknown. */
  const rateFor = (currency: string | null): { perDollar: Series | null } | null => {
    if (!currency) return null;
    const symbol = currency === "INR" ? USD_INR : fxSymbol(currency);
    const perDollar = symbol ? fx.get(symbol) ?? null : null;
    return symbol && !perDollar?.daily.length ? null : { perDollar };
  };
  const statsFor = (series: Series, instrument: Instrument | null): StoredStats | null => {
    const { item, market } = instrument ?? {};
    const currency = item?.currency ?? series.currency;
    const home = market ? homes.get(market.slug) ?? null : null;
    const rate = rateFor(currency);
    const fxDaily = rate && { unitsPerDollar: rate.perDollar?.daily ?? null, usdInr: usdInr.daily };
    const inINR = fxDaily ? inRupees(series.daily, fxDaily.unitsPerDollar, fxDaily.usdInr) : [];
    const stats = longStats({
      kind: item ? item.kind ?? "price" : "index", currency, daily: series.daily, monthly: series.monthly,
      rupees: rate && { daily: inINR, unitsPerDollar: rate.perDollar && monthCloses(rate.perDollar.monthly, rate.perDollar.daily), usdInr: usdInrMonths },
      home: home && home.symbol !== item?.symbol ? home : null,
      nifty: instrument ? nifty : null,
      everyDay: market?.everyDay, sessions: market?.everyDay ? EVERY_DAY_SESSIONS : undefined,
    });
    if (!stats) return null;
    const row = item ? marketRow(item, series.raw, fxDaily, Date.now(), market?.everyDay ? EVERY_DAY_SESSIONS : undefined) : null;
    // A symbol whose last close is weeks old has been delisted or renamed: its stored figures are left to age out.
    if (item && !row) return null;
    const isMoney = item !== undefined && (item.kind ?? "price") === "price";
    return { ...stats, row, last_inr: isMoney && inINR.length > 0 ? inINR[inINR.length - 1].close / (currency && MAJOR_UNIT[currency] ? 100 : 1) : null };
  };

  const failed: string[] = [];
  // First, so that a symbol replaced by another of the same name does not hold on to its address.
  const errors = await dropUnlisted(db);
  let written = 0;
  const stamp = new Date().toISOString();
  const niftyStats = niftySeries ? statsFor(niftySeries, null) : null;
  if (niftyStats) errors.push(...await store(db, TABLE, [{ symbol: NIFTY, market: "india", slug: null, name: "Nifty 50", stats: niftyStats, stats_at: stamp }], "symbol", observation));
  for (const batch of chunks(INSTRUMENTS, SYMBOLS_AT_ONCE)) {
    const missing = batch.map((i) => i.item.symbol).filter((s) => !anchors.has(s));
    const series = new Map([...anchors, ...(missing.length > 0 ? await fetchSeries(missing) : [])]);
    const rows = batch.flatMap((instrument) => {
      const own = series.get(instrument.item.symbol);
      const stats = own ? statsFor(own, instrument) : null;
      if (!stats) failed.push(instrument.item.symbol);
      return stats ? [{ ...identity(instrument), stats, stats_at: stamp }] : [];
    });
    const problems = await store(db, TABLE, rows, "symbol", observation);
    errors.push(...problems);
    if (problems.length === 0) written += rows.length;
    await pause(PAUSE_MS);
  }
  return { written, failed: [...errors, ...failed], blocked: errors.length > 0 || written < INSTRUMENTS.length / 2 };
}

/** Rows of instruments no longer in the catalog: their pages are gone, so a build must not be sent to them. */
async function dropUnlisted(db: Db): Promise<string[]> {
  const { data, error } = await db.from(TABLE).select("symbol");
  if (error) return [`${TABLE} read: ${error.message}`];
  const listed = new Set([NIFTY, ...INSTRUMENTS.map((i) => i.item.symbol)]);
  const gone = (data as { symbol: string }[]).map((r) => r.symbol).filter((s) => !listed.has(s));
  const results = await Promise.all(gone.map((symbol) => db.from(TABLE).delete().eq("symbol", symbol)));
  return results.flatMap((r) => (r.error ? [`${TABLE} delete: ${r.error.message}`] : []));
}

async function fetchEvents(symbol: string): Promise<unknown> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=10y&interval=3mo&events=div%2Csplit`;
  const res = await fetch(url, { headers: { "User-Agent": YAHOO_UA }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) { await res.body?.cancel(); return null; }
  return await res.json();
}

/** Market value, earnings per share and the next results date; one call covers a whole batch. */
async function fetchValuations(symbols: string[]): Promise<Map<string, Valuation>> {
  const session = await getYahooCrumb();
  if (!session) return new Map();
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbols.join(","))}&crumb=${encodeURIComponent(session.crumb)}`;
  const res = await fetch(url, { headers: { "User-Agent": YAHOO_UA, Cookie: session.cookie }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) { await res.body?.cancel(); return new Map(); }
  return parseQuotes(await res.json());
}

type StoredQuote = { symbol: string; company_at: string | null; last: number | null; currency: string | null; as_of: string | null };

async function syncCompanies(db: Db, observation: SyncObservation): Promise<Outcome> {
  const { data, error } = await db.from(TABLE).select("symbol,company_at,last:stats->last,currency:stats->>currency,as_of:stats->>as_of");
  if (error) return { written: 0, failed: [error.message], blocked: true };
  const stored = new Map((data as unknown as StoredQuote[]).map((r) => [r.symbol, r]));
  const checkedAt = (i: Instrument) => Date.parse(stored.get(i.item.symbol)?.company_at ?? "") || 0;
  const due = INSTRUMENTS.filter((i) => i.item.sector && Date.now() - checkedAt(i) > COMPANY_FRESH_MS).sort((a, b) => checkedAt(a) - checkedAt(b));
  const batch = due.slice(0, COMPANIES_PER_RUN);
  if (batch.length === 0) return { written: 0, failed: [], wrapped: true };

  const valuations = await fetchValuations(batch.map((i) => i.item.symbol)).catch(() => new Map<string, Valuation>());
  // Without this, one refusal would blank two dozen companies' stored market values.
  if (valuations.size === 0) return { written: 0, failed: ["Yahoo gave no market values"], blocked: true };
  const rates = liveRates(await fetchCharts(CURRENCIES.map((c) => fxSymbol(c.code)).filter((s): s is string => s !== null), "1d"));
  const perUsd = new Map(Object.entries(rates).map(([code, rate]) => [code, rate.per_usd]));
  const stamp = new Date().toISOString();
  const silent: string[] = [];
  const rows: object[] = [];
  for (const group of chunks(batch, COMPANIES_AT_ONCE)) {
    rows.push(...await Promise.all(group.map(async (instrument) => {
      const { symbol } = instrument.item;
      const [accounts, events] = await Promise.all([fetchTimeseries(symbol, COMPANY_SERIES, STATEMENT_YEARS).catch(() => null), fetchEvents(symbol).catch(() => null)]);
      const company = parseCompany(accounts, events, valuations.get(symbol) ?? null);
      if (!company) { silent.push(symbol); return { ...identity(instrument), company_at: stamp }; }
      const quote = stored.get(symbol);
      const price = quote?.last && quote.currency && quote.as_of ? { price: quote.last, currency: quote.currency, as_of: quote.as_of } : null;
      return { ...identity(instrument), company, facts: companyFacts(company, price, perUsd), company_at: stamp };
    })));
    await pause(PAUSE_MS);
  }
  // Nobody answering is Yahoo refusing us, not two dozen companies without accounts: leave them due and stop the loop.
  if (silent.length === batch.length) return { written: 0, failed: ["Yahoo answered for no company"], blocked: true };
  // Rows in one upsert must carry the same columns, or PostgREST blanks the ones a row leaves out.
  const [full, checked] = [rows.filter((r) => "company" in r), rows.filter((r) => !("company" in r))];
  const errors = [...await store(db, TABLE, full, "symbol", observation), ...await store(db, TABLE, checked, "symbol", observation)];
  return { written: full.length, failed: [...errors, ...silent], wrapped: due.length <= batch.length, blocked: errors.length > 0 };
}

async function readReport(url: string): Promise<string> {
  // The OECD's server answers 500 to the runtime's default "Accept-Language: *".
  const res = await fetch(url, { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(REPORT_TIMEOUT_MS) });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return await res.text();
}

const bySymbol = new Map(INSTRUMENTS.map((i) => [i.item.symbol, i]));

/** Each report on its own: one agency being down must not cost the others their update. */
async function syncReports(db: Db, observation: SyncObservation): Promise<Outcome> {
  const failed: string[] = [];
  let written = 0;
  const attempt = async (name: string, load: () => Promise<{ table: string; key: string; rows: object[] }>) => {
    try {
      const { table, key, rows } = await load();
      if (rows.length === 0) throw new Error("no figures in the answer");
      const errors = await store(db, table, rows, key, observation);
      failed.push(...errors);
      if (errors.length === 0) written += rows.length;
    } catch (err) {
      console.warn(`${name}:`, err instanceof Error ? err.message : String(err));
      failed.push(name);
      observation.recordFailure(name, 1);
    }
  };
  const extra = (symbol: string, reports: object) => {
    const instrument = bySymbol.get(symbol);
    return instrument ? [{ ...identity(instrument), extra: reports, extra_at: new Date().toISOString() }] : [];
  };

  await attempt("futures positions", async () => {
    const weeks = parsePositions(JSON.parse(await readReport(positionsUrl(isoDaysAgo(POSITION_WEEKS * 7)))));
    // Gas in storage sits on the same row as natural gas's positions, so the two are written together.
    const gas = await readReport("https://ir.eia.gov/ngs/wngsr.json").then(parseGasStorage).catch(() => null);
    if (!gas) failed.push("gas storage");
    return { table: TABLE, key: "symbol", rows: Object.entries(CFTC_CONTRACTS).flatMap(([symbol, code]) => (weeks.has(code) ? extra(symbol, { positions: weeks.get(code), ...(symbol === "NG=F" && gas ? { gas } : {}) }) : [])) };
  });
  await attempt("fear and greed", async () => {
    const mood = parseMood(JSON.parse(await readReport("https://api.alternative.me/fng/?limit=400")));
    return { table: TABLE, key: "symbol", rows: mood.length > 0 ? extra("BTC-USD", { mood }) : [] };
  });
  for (const measure of Object.keys(RATE_SERIES) as (keyof typeof RATE_SERIES)[]) {
    await attempt(`interest rates ${measure}`, async () => {
      const since = `${new Date().getUTCFullYear() - RATE_YEARS}-01`;
      const rows = parseOecdRates(await readReport(oecdRatesUrl(measure, ["IND", ...WORLD_BANK_COUNTRIES], since)));
      return { table: "macro_monthly", key: "series,period,source", rows: rows.map((r) => ({ ...r, source: "oecd", fetched_at: new Date().toISOString() })) };
    });
  }
  return { written, failed, blocked: written === 0 };
}

const STEPS: Record<string, (db: Db, observation: SyncObservation) => Promise<Outcome>> = { prices: syncPrices, companies: syncCompanies, reports: syncReports };
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return reply({ error: "Unauthorized" }, 401);
  const asked = (await readJsonObject<{ step: unknown }>(req)).step ?? "companies";
  const step = typeof asked === "string" && Object.hasOwn(STEPS, asked) ? asked : null;
  if (!step) return reply({ error: "Unknown step" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const observation = new SyncObservation(db, `${JOB}-${step}`);
  await observation.open({ step });
  try {
    const { written, failed, wrapped, blocked } = await STEPS[step](db, observation);
    await observation.close({ status: blocked ? "failed" : "ok", detail: { written, failed: failed.slice(0, 60), wrapped }, error: blocked ? failed.slice(0, 5).join("; ") : undefined });
    return reply({ ok: !blocked, step, written, wrapped: wrapped ?? true, failed: failed.slice(0, 60) }, blocked ? 502 : 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`sync-world ${step}:`, message);
    await observation.close({ status: "failed", error: message });
    return reply({ ok: false, step, error: message }, 500);
  }
});
