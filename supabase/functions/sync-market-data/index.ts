// Market data from NSE, BSE, niftyindices and NSDL, one dataset per call:
//
//   POST { dataset: "index_valuation" | "participant_oi" | "option_chain" | "fo_bhavcopy" | "eq_eod"
//          | "pledges" | "deals" | "nse_ipos" | "fpi" | "fpi_sectors" | "week52" | "movers"
//          | "constituents" | "index_weights" | "index_months" | "market_activity" | "securities" | "surveillance" | "mwpl" | "oi_spurts" | "lot_sizes" | "calendar"
//          | "cd_derivatives" | "fo_volatility" | "sast" | "credit_ratings" | "announcements" | "etfs" | "bonds" | "trusts" | "site_index"
//          | "gift_nifty" | "daily_edition" | "macro_ingest", backfill?: true, since?: "YYYY-MM-DD", rows?: [...] }
//
// A daily call takes the latest file; `backfill` walks back through dates from
// a cursor (sync_cursors "backfill:<dataset>") and answers `wrapped` when it
// reaches the dataset's history limit. `macro_ingest` stores MoSPI rows the
// GitHub-side collector posts (MoSPI needs legacy TLS the edge cannot do).
//
// Parsers: _shared/market-files.ts, _shared/market-extra.ts, _shared/option-chain.ts.
// Trigger: .github/workflows/market-data-sync.yml. Protected by SYNC_SECRET.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { fetchNseJsonText, NSE_HEADERS } from "../_shared/nse.ts";
import { EQUITY_LIST_URL, SME_LIST_URL, parseSecurities } from "../_shared/nse-securities.ts";
import { BSE_HEADERS } from "../_shared/bse.ts";
import { istDate } from "../_shared/ipo-status.ts";
import { canonicalIpoKey, ipoAliases } from "../_shared/ipo-parse.ts";
import { symbolResolver } from "../_shared/ticker.ts";
import {
  ddmmyyyy, isoDate, parseAsm, parseBseBhavcopy, parseConstituents, parseDeals, parseFoBan, parseGsm, parseIndexCloseAll, parseMarketActivity,
  parseCombineOi, parseLotSizes, parseMovers, parseOiSpurts, parseNseBhavdataFull, parseNseIpos, parseParticipantOi, parsePledges, parseWeek52,
  NSE_IX_RATES_URL, parseBandHitters, parseBreadth, parseGiftNiftyFutures, parseMarketStatus, parseVix, pickGiftNifty, parsePreOpen, parseVariations, parseWeek52Live,
  weekdaysBack, yyyymmdd, withGiftNifty, type GiftNiftyQuote, type MarketStatus,
} from "../_shared/market-files.ts";
import { fortnightlyReportLinks, parseBseResultsCalendar, parseFpiDaily, parseFpiSectorFortnightly, parseNseEventCalendar, type MacroMonthly } from "../_shared/market-extra.ts";
import { parseAnnouncementsJson, parseCreditRatings, parseSast, ratingSymbolLookup } from "../_shared/nse-filings.ts";
import { lastTrade, parseCompanyTrades, parseDebtList, parseGoldBonds, parseGovernmentTrades, withGovernmentList } from "../_shared/nse-bonds.ts";
import { siteEntries } from "../_shared/site-index.ts";
import { syncTrusts } from "./trusts.ts";
import { readSiteSources } from "../_shared/site-index-read.ts";
import { parseEtfList, parseEtfs } from "../_shared/nse-etf.ts";
import { allPages } from "../_shared/paging.ts";
import { currentOnly, renamedSymbols } from "../_shared/renamed-stocks.ts";
import { parseLargeHolders, weekWindows } from "../_shared/large-holders.ts";
import { parseCdBhavcopy, parseFoVolatility } from "../_shared/nse-derivatives.ts";
import { parseFoBhavcopy, summariseUnderlyings, unzipFirstFile } from "../_shared/fo-bhavcopy.ts";
import { isZip, parseIndexWeights, WEIGHT_FILES, weightUrls } from "../_shared/index-weights.ts";
import { unzipFile } from "../_shared/unzip.ts";
import { aroundSpot, contractInfoUrl, INDEX_UNDERLYINGS, isAfterClose, optionChainUrl, parseContractInfo, parseOptionChainV3, summariseChain } from "../_shared/option-chain.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ARCHIVE = "https://nsearchives.nseindia.com";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RUN_BUDGET_MS = 90_000;

class NotFound extends Error {}

async function fetchText(url: string, headers: Record<string, string> = NSE_HEADERS): Promise<string> {
  const res = await fetch(url, { headers: { ...headers, Accept: "*/*" }, signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) { await res.body?.cancel(); throw new NotFound(url); }
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status} for ${new URL(url).pathname}`); }
  const text = await res.text();
  // NSE answers a missing archive file with an HTML "Resource not found" page and a 200 from some edges.
  if (/^\s*<!DOCTYPE html/i.test(text) && /not found/i.test(text)) throw new NotFound(url);
  return text;
}
async function fetchJson(url: string, headers: Record<string, string> = NSE_HEADERS) {
  try {
    return JSON.parse(await fetchNseJsonText(url, { ...headers, Accept: "*/*" }));
  } catch (e) {
    if (/^HTTP 404 /.test((e as Error).message)) throw new NotFound(url);
    throw e;
  }
}

/** GIFT Nifty from NSE's status feed and NSE IX, whichever is newer; the stored quote when neither has one. */
async function giftNifty(sb: SupabaseClient, fromNse: GiftNiftyQuote | null, today: string): Promise<GiftNiftyQuote | null> {
  const fromIx = await fetchJson(NSE_IX_RATES_URL).then((raw) => parseGiftNiftyFutures(raw, today)).catch((e) => {
    console.error(`sync-market-data: NSE IX rates failed: ${(e as Error).message}`);
    return null;
  });
  const quote = pickGiftNifty([fromNse, fromIx], null, Date.now());
  if (quote) return quote;
  console.error("sync-market-data: no GIFT Nifty quote from NSE or NSE IX - keeping the stored one while it is recent");
  const { data, error } = await sb.from("market_snapshots").select("payload").eq("kind", "market_status").maybeSingle();
  if (error) console.error(`sync-market-data: stored GIFT Nifty read failed: ${error.message}`);
  return pickGiftNifty([], (data?.payload as MarketStatus | undefined)?.gift_nifty ?? null, Date.now());
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { headers: { ...NSE_HEADERS, Accept: "*/*" }, signal: AbortSignal.timeout(40_000) });
  if (res.status === 404) { await res.body?.cancel(); throw new NotFound(url); }
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status} for ${new URL(url).pathname}`); }
  return new Uint8Array(await res.arrayBuffer());
}

async function upsert(sb: SupabaseClient, table: string, rows: Record<string, unknown>[], onConflict: string): Promise<number> {
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + 1000), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  return rows.length;
}

/** The newest weekday file that exists, trying back up to `days` weekdays from today. */
async function latestFile(urlFor: (iso: string) => string, days = 7, headers?: Record<string, string>): Promise<{ date: string; text: string } | null> {
  for (const date of weekdaysBack(istDate(), days)) {
    try { return { date, text: await fetchText(urlFor(date), headers) }; } catch (e) { if (!(e instanceof NotFound)) throw e; }
    await sleep(600);
  }
  return null;
}

/** Calendar days of sessions the /daily pages are recomputed for: about seven sessions. */
const DAILY_EDITION_DAYS = 10;
const MIN_BONDS = 4000;
const MIN_GOLD_BONDS = 20;
/** NSE lists about 370 ETFs. */
const MIN_ETFS = 200;

/** Every listed bond, and the day's trades on top of the last price each one had. */
/** Stocks, funds and foreign companies come to about 9,000; far fewer means a table was read empty. */
const MIN_SITE_ENTRIES = 5_000;

async function syncBonds(sb: SupabaseClient) {
  const listed = parseDebtList(await fetchText(`${ARCHIVE}/content/equities/DEBT.csv`));
  const government = await fetchJson("https://www.nseindia.com/api/liveBonds-traded-on-cm?type=gsec");
  const company = await fetchJson("https://www.nseindia.com/api/liveBonds-traded-on-cm?type=bonds");
  const gold = parseGoldBonds(await fetchJson("https://www.nseindia.com/api/sovereign-gold-bonds"));
  const updated_at = new Date().toISOString();
  const bonds = withGovernmentList(listed, government).map((b) => ({ ...b, updated_at }));
  if (listed.length < MIN_BONDS || gold.bonds.length < MIN_GOLD_BONDS) return { rows: 0, note: `only ${listed.length} bonds and ${gold.bonds.length} gold bonds parsed - kept the previous lists` };

  const byCode = new Map([...parseGovernmentTrades(government), ...parseCompanyTrades(company)].map((t) => [t.code, t]));
  const goldByCode = new Map(gold.trades.map((t) => [t.code, t]));
  const goldRows = gold.bonds.map((b) => ({ ...b, updated_at }));
  // The lists first, without a price, so a bond that did not trade keeps its last one; then the ones that did.
  const rows = await upsert(sb, "nse_bonds", bonds, "isin") + await upsert(sb, "nse_gold_bonds", goldRows, "symbol");
  await upsert(sb, "nse_bonds", bonds.flatMap((b) => { const t = byCode.get(b.isin); return t ? [{ ...b, ...lastTrade(t) }] : []; }), "isin");
  await upsert(sb, "nse_gold_bonds", goldRows.flatMap((b) => { const t = goldByCode.get(b.symbol); return t ? [{ ...b, ...lastTrade(t) }] : []; }), "symbol");
  const known = new Set(bonds.map((b) => b.isin));
  const trades = [...[...byCode.values()].filter((t) => known.has(t.code)), ...gold.trades];
  await upsert(sb, "nse_bond_trades", trades, "code,trade_date");
  // Repaid bonds drop off the lists; their trades stay.
  const gone = new Date(Date.now() - 5 * 86_400_000).toISOString();
  for (const table of ["nse_bonds", "nse_gold_bonds"]) {
    const { error } = await sb.from(table).delete().lt("updated_at", gone);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  return { rows, traded: trades.length };
}

/** What each ETF follows and its ISIN, which ties the listing to AMFI's record of the fund. */
async function syncEtfList(sb: SupabaseClient): Promise<number | string> {
  const updated_at = new Date().toISOString();
  const list = parseEtfList(await fetchText(`${ARCHIVE}/content/equities/eq_etfseclist.csv`)).map((r) => ({ ...r, updated_at }));
  if (list.length < MIN_ETFS) return `only ${list.length} ETFs in the list - kept the previous one`;
  const rows = await upsert(sb, "nse_etf_list", list, "symbol");
  const gone = await sb.from("nse_etf_list").delete().lt("updated_at", new Date(Date.now() - 5 * 86_400_000).toISOString());
  if (gone.error) throw new Error(`nse_etf_list: ${gone.error.message}`);
  const { error } = await sb.rpc("mf_tidy");
  if (error) throw new Error(`mf_tidy: ${error.message}`);
  return rows;
}

/** Rebuild the list of names behind the site search and Ask AI. */
async function syncSiteIndex(sb: SupabaseClient) {
  const entries = siteEntries(await readSiteSources(sb));
  if (entries.length < MIN_SITE_ENTRIES) return { rows: 0, note: `only ${entries.length} names found - kept the previous list` };
  const updated_at = new Date().toISOString();
  const rows = await upsert(sb, "site_index", entries.map((e) => ({ ...e, updated_at })), "kind,code");
  const { error } = await sb.from("site_index").delete().lt("updated_at", updated_at);
  if (error) throw new Error(`site_index: ${error.message}`);
  return { rows };
}

type Ctx = { sb: SupabaseClient; started: number };

const LARGE_HOLDER_DAYS = 10;
/** The furthest back `since` may reach: 14 months. */
const LARGE_HOLDER_MAX_DAYS = 427;

/**
 * Regulation 29 disclosures, a week at a time, oldest first. A week that NSE does not answer
 * fails the call; a long `since` that outlasts the run answers `next_since` to carry on from.
 */
async function syncLargeHolders(ctx: Ctx, today: string, asked: unknown) {
  if (asked !== undefined && !(typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked))) throw new Error("since must be YYYY-MM-DD");
  const floor = daysAgo(LARGE_HOLDER_MAX_DAYS);
  const since = typeof asked === "string" ? (asked < floor ? floor : asked) : daysAgo(LARGE_HOLDER_DAYS - 1);
  let rows = 0, skipped = 0;
  for (const [from, to] of weekWindows(since, today)) {
    if (Date.now() - ctx.started > RUN_BUDGET_MS) return { rows, skipped, since, next_since: from };
    const url = `https://www.nseindia.in/api/corporate-sast-reg29?index=equities&from_date=${ddmmyyyyDash(from)}&to_date=${ddmmyyyyDash(to)}`;
    try {
      const parsed = parseLargeHolders(await fetchJson(url));
      const fetched_at = new Date().toISOString();
      rows += await upsert(ctx.sb, "large_holder_changes", parsed.rows.map((r) => ({ ...r, fetched_at })), "application_no");
      skipped += parsed.skipped;
    } catch (e) {
      throw new Error(`large holders from ${from} (${rows} rows stored before it): ${(e as Error).message}`);
    }
    await sleep(1200);
  }
  return { rows, skipped, since };
}

/** A file that opens but cannot be read. */
class Unreadable extends Error {}
const MAX_UNREADABLE = 2;

/** Walk back through dates from the stored cursor, `perCall` files a call, to `limitDays` of history. */
async function backfill(ctx: Ctx, dataset: string, limitDays: number, perCall: number, handle: (date: string) => Promise<number>) {
  const job = `backfill:${dataset}`;
  const { data } = await ctx.sb.from("sync_cursors").select("cursor").eq("job", job).maybeSingle();
  const oldestAllowed = new Date(Date.now() - limitDays * 86_400_000).toISOString().slice(0, 10);
  const from = data?.cursor ? weekdaysBack(data.cursor as string, 2)[1] : istDate();
  let rows = 0, files = 0, missing = 0, last: string | null = data?.cursor ?? null;
  const unreadable: string[] = [];
  for (const date of weekdaysBack(from, perCall)) {
    if (date < oldestAllowed || Date.now() - ctx.started > RUN_BUDGET_MS) break;
    try { rows += await handle(date); files++; } catch (e) {
      if (e instanceof NotFound) missing++;
      // One odd file is passed over and named; several mean the layout changed, and the walk must stop.
      else if (e instanceof Unreadable && unreadable.length < MAX_UNREADABLE) { unreadable.push(date); console.error(e.message); }
      else throw e;
    }
    last = date;
    await ctx.sb.from("sync_cursors").upsert({ job, cursor: last, updated_at: new Date().toISOString() }, { onConflict: "job" });
    await sleep(800);
  }
  return { rows, files, missing, unreadable, cursor: last, wrapped: !last || last <= oldestAllowed || weekdaysBack(last, 2)[1] < oldestAllowed };
}

// ---------------------------------------------------------------------------

const indexValuationFor = (ctx: Ctx) => async (date: string) =>
  await upsert(ctx.sb, "index_valuation_daily", parseIndexCloseAll(await fetchText(`${ARCHIVE}/content/indices/ind_close_all_${ddmmyyyy(date)}.csv`)), "index_name,trade_date");

/** The first year of the market activity history. NSE's file goes back further, but the site's other ten-year tables do not. */
const ACTIVITY_SINCE = "2016-01-01";
const marketActivityFor = (ctx: Ctx) => async (date: string) => {
  const row = parseMarketActivity(await fetchText(`${ARCHIVE}/archives/equities/mkt/MA${ddmmyyyy(date).slice(0, 4)}${date.slice(2, 4)}.csv`));
  // A file that opens but holds no total is a changed layout, not a holiday.
  if (!row) throw new Unreadable(`market_activity: no totals in the file of ${date}`);
  return await upsert(ctx.sb, "market_activity_daily", [row], "trade_date");
};

/** Month-end closes before index_valuation_daily begins, one file a month, back to December 2015 when NSE's names became today's. */
async function indexMonths(ctx: Ctx): Promise<Record<string, unknown>> {
  const job = "backfill:index_months", oldest = "2015-12";
  const daily = await ctx.sb.from("index_valuation_daily").select("trade_date").order("trade_date").limit(1).maybeSingle();
  const newest = await ctx.sb.from("index_valuation_daily").select("trade_date").order("trade_date", { ascending: false }).limit(1).maybeSingle();
  if (!daily.data || !newest.data) throw new Error("index_months: no daily index file is stored yet");
  const named = await ctx.sb.from("index_valuation_daily").select("index_name").eq("trade_date", newest.data.trade_date).limit(1000);
  if (named.error) throw new Error(`index_months: ${named.error.message}`);
  // NSE has changed the case of some names since ("NIFTY Midcap 100"); an index it no longer publishes is not kept.
  const names = new Map((named.data ?? []).map((r) => [String(r.index_name).toLowerCase(), String(r.index_name)]));
  const { data: cursor } = await ctx.sb.from("sync_cursors").select("cursor").eq("job", job).maybeSingle();
  let month = String(cursor?.cursor ?? daily.data.trade_date).slice(0, 7), rows = 0;
  while (month > oldest && Date.now() - ctx.started < RUN_BUDGET_MS) {
    // Day 0 of a month is the last day of the one before it.
    const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
    let found = false;
    for (const date of weekdaysBack(end, 5)) {
      try {
        const closes = parseIndexCloseAll(await fetchText(`${ARCHIVE}/content/indices/ind_close_all_${ddmmyyyy(date)}.csv`)).flatMap((r) => {
          const index_name = names.get(r.index_name.toLowerCase());
          return index_name && r.close !== null && r.close > 0 ? [{ index_name, trade_date: r.trade_date, close: r.close }] : [];
        });
        rows += await upsert(ctx.sb, "index_month_closes", closes, "index_name,trade_date");
        found = true;
      } catch (e) { if (!(e instanceof NotFound)) throw e; }
      await sleep(800);
      if (found) break;
    }
    if (!found) throw new Error(`index_months: no file in the last week of ${end.slice(0, 7)}`);
    month = end.slice(0, 7);
    await ctx.sb.from("sync_cursors").upsert({ job, cursor: `${month}-01`, updated_at: new Date().toISOString() }, { onConflict: "job" });
  }
  return { rows, cursor: month, wrapped: month <= oldest };
}

const participantOiFor = (ctx: Ctx) => async (date: string) =>
  await upsert(ctx.sb, "participant_oi_daily", parseParticipantOi(await fetchText(`${ARCHIVE}/content/nsccl/fao_participant_oi_${ddmmyyyy(date)}.csv`)), "trade_date,client_type");

const cdDerivativesFor = (ctx: Ctx) => async (date: string) => {
  const { futures, options } = parseCdBhavcopy(await unzipFirstFile(await fetchBytes(`${ARCHIVE}/archives/cd/bhav/BhavCopy_NSE_CD_0_0_0_${yyyymmdd(date)}_F_0000.csv.zip`)));
  return await upsert(ctx.sb, "cd_futures_daily", futures, "trade_date,symbol,expiry") + await upsert(ctx.sb, "cd_options_daily", options, "trade_date,symbol");
};

const foVolatilityFor = (ctx: Ctx) => async (date: string) =>
  await upsert(ctx.sb, "fo_volatility_daily", parseFoVolatility(await fetchText(`${ARCHIVE}/archives/nsccl/volt/FOVOLT_${ddmmyyyy(date)}.csv`)), "trade_date,symbol");

async function bseCodes(sb: SupabaseClient): Promise<Map<string, string>> {
  // Paged: one read stopped at 1,000 of the 2,549 companies with a code, so the rest had no BSE bars.
  const profiles = await allPages<{ symbol: string; bse_code: string | null }>((from, to) =>
    sb.from("stock_profiles").select("symbol,bse_code").not("bse_code", "is", null).order("symbol").range(from, to));
  return new Map(currentOnly(profiles, await renamedSymbols(sb)).filter((p) => /^\d{6}$/.test(String(p.bse_code))).map((p) => [String(p.bse_code), p.symbol]));
}

const eqEodFor = (ctx: Ctx, codes: Map<string, string>) => async (date: string) => {
  const nse = parseNseBhavdataFull(await fetchText(`${ARCHIVE}/products/content/sec_bhavdata_full_${ddmmyyyy(date)}.csv`));
  let rows = await upsert(ctx.sb, "eq_eod", nse, "symbol,exchange,series,trade_date");
  // The day's advance/decline counts for Market Pulse. Logged, not thrown: the
  // bars are the dataset, the breadth row is derived and recomputed next run.
  const { error: breadthError } = await ctx.sb.rpc("refresh_market_breadth_daily", { p_since: date });
  if (breadthError) console.error(`breadth ${date}: ${breadthError.message}`);
  try {
    const bse = parseBseBhavcopy(await fetchText(`https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_${yyyymmdd(date)}_F_0000.CSV`, BSE_HEADERS), codes);
    rows += await upsert(ctx.sb, "eq_eod", bse, "symbol,exchange,series,trade_date");
  } catch (e) {
    if (!(e instanceof NotFound)) console.error(`BSE bhavcopy ${date}: ${(e as Error).message}`);
  }
  // A company with a new symbol brings its history along. Logged, not thrown: the next run does it again.
  const { error: renameError } = await ctx.sb.rpc("carry_renamed_records");
  if (renameError) console.error(`renamed companies ${date}: ${renameError.message}`);
  return rows;
};

/**
 * Keeps the price table's growth bounded (~100 MB a year for every NSE
 * security): stocks the site tracks keep their whole history; every other
 * security keeps 400 days. One day's slice past the cut-off per run.
 */
async function pruneUntracked(sb: SupabaseClient): Promise<number | string> {
  const cutoff = daysAgo(400);
  const { data: tracked } = await sb.from("screener_stocks").select("symbol");
  const keep = (tracked ?? []).map((t) => t.symbol as string);
  if (keep.length === 0) return 0;
  const { error, count } = await sb.from("eq_eod").delete({ count: "exact" })
    .lt("trade_date", cutoff).gte("trade_date", daysAgo(430))
    .not("symbol", "in", `(${keep.map((k) => `"${k.replace(/"/g, '""')}"`).join(",")})`);
  return error ? `prune failed: ${error.message}` : count ?? 0;
}

async function universeResolver(sb: SupabaseClient) {
  const { data } = await sb.from("screener_stocks").select("symbol,name");
  return symbolResolver((data ?? []) as { symbol: string; name: string }[]);
}

const nseDay = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
/** "2026-12-11" -> "11-12-2026", the date form NSE's filing APIs take. */
const ddmmyyyyDash = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

const CONSTITUENT_FILES: Record<string, string> = {
  "NIFTY 50": "ind_nifty50list.csv", "NIFTY NEXT 50": "ind_niftynext50list.csv", "NIFTY 100": "ind_nifty100list.csv",
  "NIFTY 200": "ind_nifty200list.csv", "NIFTY 500": "ind_nifty500list.csv", "NIFTY MIDCAP 150": "ind_niftymidcap150list.csv",
  "NIFTY SMALLCAP 250": "ind_niftysmallcap250list.csv", "NIFTY BANK": "ind_niftybanklist.csv", "NIFTY IT": "ind_niftyitlist.csv",
  "NIFTY AUTO": "ind_niftyautolist.csv", "NIFTY PHARMA": "ind_niftypharmalist.csv", "NIFTY FMCG": "ind_niftyfmcglist.csv",
  "NIFTY METAL": "ind_niftymetallist.csv", "NIFTY REALTY": "ind_niftyrealtylist.csv", "NIFTY ENERGY": "ind_niftyenergylist.csv",
  "NIFTY FINANCIAL SERVICES": "ind_niftyfinancelist.csv", "NIFTY PSU BANK": "ind_niftypsubanklist.csv", "NIFTY MEDIA": "ind_niftymedialist.csv",
  "NIFTY HEALTHCARE": "ind_niftyhealthcarelist.csv", "NIFTY OIL & GAS": "ind_niftyoilgaslist.csv", "NIFTY CONSUMER DURABLES": "ind_niftyconsumerdurableslist.csv",
  "NIFTY PRIVATE BANK": "ind_nifty_privatebanklist.csv",
  // Ranks 501-750, and the 750 together: the screener universe (fetch-screener-data).
  "NIFTY MICROCAP 250": "ind_niftymicrocap250_list.csv", "NIFTY TOTAL MARKET": "ind_niftytotalmarket_list.csv",
};

const MACRO_SERIES = new Set(["CPI (Combined)", "IIP (General)", "WPI (All commodities)"]);

// ---------------------------------------------------------------------------

async function run(ctx: Ctx, dataset: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { sb } = ctx;
  const today = istDate();
  switch (dataset) {
    case "index_valuation": {
      if (body.backfill) return await backfill(ctx, dataset, 730, 30, indexValuationFor(ctx));
      const f = await latestFile((d) => `${ARCHIVE}/content/indices/ind_close_all_${ddmmyyyy(d)}.csv`);
      if (!f) return { rows: 0, note: "no file in the last week" };
      return { date: f.date, rows: await upsert(sb, "index_valuation_daily", parseIndexCloseAll(f.text), "index_name,trade_date") };
    }
    case "participant_oi": {
      if (body.backfill) return await backfill(ctx, dataset, 365, 30, participantOiFor(ctx));
      const f = await latestFile((d) => `${ARCHIVE}/content/nsccl/fao_participant_oi_${ddmmyyyy(d)}.csv`);
      if (!f) return { rows: 0, note: "no file in the last week" };
      return { date: f.date, rows: await upsert(sb, "participant_oi_daily", parseParticipantOi(f.text), "trade_date,client_type") };
    }
    case "cd_derivatives": {
      if (body.backfill) return await backfill(ctx, dataset, 365, 12, cdDerivativesFor(ctx));
      for (const date of weekdaysBack(today, 6)) {
        try { return { date, rows: await cdDerivativesFor(ctx)(date) }; } catch (e) { if (!(e instanceof NotFound)) throw e; }
        await sleep(600);
      }
      return { rows: 0, note: "no currency bhavcopy in the last week - kept the previous days" };
    }
    case "fo_volatility": {
      if (body.backfill) return await backfill(ctx, dataset, 365, 30, foVolatilityFor(ctx));
      const f = await latestFile((d) => `${ARCHIVE}/archives/nsccl/volt/FOVOLT_${ddmmyyyy(d)}.csv`);
      if (!f) return { rows: 0, note: "no file in the last week" };
      return { date: f.date, rows: await upsert(sb, "fo_volatility_daily", parseFoVolatility(f.text), "trade_date,symbol") };
    }
    case "option_chain": {
      const out: Record<string, unknown>[] = [];
      const skipped: string[] = [];
      for (const symbol of INDEX_UNDERLYINGS) {
        const expiries = parseContractInfo(await fetchJson(contractInfoUrl(symbol), { ...NSE_HEADERS, Referer: "https://www.nseindia.com/option-chain" }));
        for (const expiry of expiries.slice(0, 2)) {
          await sleep(1200);
          const chain = parseOptionChainV3(await fetchJson(optionChainUrl(symbol, expiry), { ...NSE_HEADERS, Referer: "https://www.nseindia.com/option-chain" }), expiry);
          if (chain.rows.length === 0) continue;
          // The 09:30 run reads a live chain; only a post-close chain is the day's close.
          if (!isAfterClose(chain.timestamp)) { skipped.push(`${symbol} ${expiry}`); continue; }
          const s = summariseChain(chain.rows);
          // NSE's own timestamp dates the snapshot, so a weekend run files it under Friday.
          const tradeDate = (chain.timestamp ? isoDate(chain.timestamp) : null) ?? today;
          out.push({
            trade_date: tradeDate, symbol, expiry: isoDate(expiry), spot: chain.spot,
            pcr: s.pcr, max_pain: s.maxPain, total_call_oi: s.totalCallOI, total_put_oi: s.totalPutOI, call_wall: s.callWall, put_wall: s.putWall,
            strikes: aroundSpot(chain.rows, chain.spot, 25).map((r) => ({ k: r.strike, c: r.callOI, p: r.putOI, dc: r.callChange, dp: r.putChange, ci: r.callIV, pi: r.putIV })),
            captured_at: new Date().toISOString(),
          });
        }
        await sleep(1200);
      }
      return { rows: await upsert(sb, "option_chain_eod", out, "trade_date,symbol,expiry"), ...(skipped.length ? { skipped: `${skipped.length} live (market open), kept the last close` } : {}) };
    }
    case "fo_bhavcopy": {
      // Every F&O underlying: option OI by strike for the nearest expiry, and the
      // near-month future's price and OI change (build-up). ~95 ms of CPU for the file.
      for (const date of weekdaysBack(today, 7)) {
        try {
          const text = await unzipFirstFile(await fetchBytes(`${ARCHIVE}/content/fo/BhavCopy_NSE_FO_0_0_0_${yyyymmdd(date)}_F_0000.csv.zip`));
          const snaps = summariseUnderlyings(parseFoBhavcopy(text)).map((s) => ({ ...s, captured_at: new Date().toISOString() }));
          // The live index chains carry implied volatility the bhavcopy does not, so
          // where one is stored for the day only the futures columns are added to it.
          const fileDate = snaps[0]?.trade_date ?? date;
          const { data: live } = await sb.from("option_chain_eod").select("symbol,expiry").eq("trade_date", fileDate).in("symbol", INDEX_UNDERLYINGS);
          const liveKeys = new Set((live ?? []).map((r) => `${r.symbol}|${r.expiry}`));
          const futuresOnly = snaps.filter((s) => liveKeys.has(`${s.symbol}|${s.expiry}`));
          for (const s of futuresOnly) {
            const { error } = await sb.from("option_chain_eod")
              .update({ fut_close: s.fut_close, fut_prev_close: s.fut_prev_close, fut_oi: s.fut_oi, fut_oi_change: s.fut_oi_change, build_up: s.build_up, lot_size: s.lot_size })
              .eq("trade_date", fileDate).eq("symbol", s.symbol).eq("expiry", s.expiry);
            if (error) throw new Error(`option_chain_eod: ${error.message}`);
          }
          const full = snaps.filter((s) => !liveKeys.has(`${s.symbol}|${s.expiry}`));
          return { date: fileDate, underlyings: await upsert(sb, "option_chain_eod", full, "trade_date,symbol,expiry"), merged: futuresOnly.length };
        } catch (e) {
          if (!(e instanceof NotFound) && !/not a zip/.test((e as Error).message)) throw e;
        }
        await sleep(600);
      }
      return { rows: 0, note: "no F&O bhavcopy in the last week" };
    }
    case "eq_eod": {
      const codes = await bseCodes(sb);
      if (body.backfill) return await backfill(ctx, dataset, 365, 8, eqEodFor(ctx, codes));
      for (const date of weekdaysBack(today, 7)) {
        try {
          const rows = await eqEodFor(ctx, codes)(date);
          return { date, rows, pruned: await pruneUntracked(sb) };
        } catch (e) { if (!(e instanceof NotFound)) throw e; }
        await sleep(600);
      }
      return { rows: 0, note: "no file in the last week" };
    }
    case "pledges": {
      const resolve = await universeResolver(sb);
      const rows = parsePledges(await fetchJson("https://www.nseindia.in/api/corporate-pledgedata?index=equities"))
        .map((p) => ({ ...p, symbol: resolve(p.company), fetched_at: new Date().toISOString() }));
      // The feed covers ~1,500 companies, so empty is never a quiet day: fail loudly rather than log "ok".
      // nseindia.com answered with an empty list in September 2026 and again from 25 December; nseindia.in has it.
      // (The promoter pledge itself now comes from the shareholding XBRL.)
      if (rows.length === 0) throw new Error("NSE pledge feed returned no rows");
      return { rows: await upsert(sb, "pledge_snapshots", rows, "company,shp_date"), matched: rows.filter((r) => r.symbol).length };
    }
    case "deals": {
      const from = nseDay(body.backfill ? daysAgo(364) : daysAgo(10));
      const counts: Record<string, number> = {};
      // Bulk and block come from sync-bhavcopy (NSE's complete daily bulk.csv/block.csv).
      // This API caps every response at 70 rows, the OLDEST in the window, so it
      // silently dropped most of a busy day and everything after the first 70 rows.
      // Short selling has no archive source wired, so it still comes from here.
      const deals = parseDeals(await fetchJson(`https://www.nseindia.com/api/historicalOR/bulk-block-short-deals?optionType=short_selling&from=${from}&to=${nseDay(today)}`), "short");
      counts.short = await upsert(sb, "deal_history", deals, "deal_key");
      return { ...counts, note: "bulk/block are written by sync-bhavcopy (this API caps at 70 rows)" };
    }
    case "nse_ipos": {
      const [current, upcoming, past] = [
        await fetchJson("https://www.nseindia.com/api/ipo-current-issue"),
        await fetchJson("https://www.nseindia.com/api/all-upcoming-issues?category=ipo"),
        await fetchJson("https://www.nseindia.com/api/public-past-issues"),
      ];
      const since = daysAgo(730);
      const ipos = parseNseIpos(current, upcoming, past, today).filter((i) => (i.issue_end ?? i.issue_start ?? today) >= since);
      const { data: ours } = await sb.from("ipos").select("slug,name,open_date,price_band_max");
      const entries = [...(ours ?? []), ...ipos.map((i) => ({ name: i.company, open_date: i.issue_start, price_band_max: i.price_band_max }))];
      const aliases = ipoAliases(entries.map((e) => ({ name: String(e.name), open_date: (e.open_date as string | null) ?? null, price_band_max: e.price_band_max === null ? null : Number(e.price_band_max) })));
      const slugByKey = new Map((ours ?? []).map((o) => [canonicalIpoKey(String(o.name), aliases), o.slug as string]));
      const rows = ipos.map((i) => ({ ...i, ipo_slug: slugByKey.get(canonicalIpoKey(i.company, aliases)) ?? null, fetched_at: new Date().toISOString() }));
      return { rows: await upsert(sb, "nse_ipos", rows, "symbol"), matched: rows.filter((r) => r.ipo_slug).length };
    }
    case "fpi": {
      // NSDL is unreachable from this runtime (measured: "error sending request for
      // url (https://www.fpi.nsdl.co.in/...)"), while the same request from the VPS
      // host answers 200. jobs/host-fetch.sh sends the page it fetched as `html`;
      // parsing and the write stay here, exactly as macro_ingest does for MoSPI.
      const html = typeof body.html === "string" && body.html.length > 0
        ? body.html
        : await fetchText("https://www.fpi.nsdl.co.in/web/Reports/Latest.aspx", { "User-Agent": NSE_HEADERS["User-Agent"] });
      const rows = parseFpiDaily(html);
      return { rows: await upsert(sb, "fpi_daily", rows, "report_date,section,category,route"), date: rows[0]?.report_date ?? null };
    }
    case "fpi_sectors": {
      // The selection page lists every report; each report carries two fortnights,
      // so a daily call reads the newest two and a backfill every other one for a year.
      const nsdl = { "User-Agent": NSE_HEADERS["User-Agent"] };
      const links = fortnightlyReportLinks(await fetchText("https://www.fpi.nsdl.co.in/web/Reports/FPI_Fortnightly_Selection.aspx", nsdl));
      if (links.length === 0) throw new Error("no fortnightly reports listed");
      const picked = body.backfill ? links.filter((l) => l.date >= daysAgo(400)).filter((_, i) => i % 2 === 0) : links.slice(0, 2);
      let rows = 0;
      const read: string[] = [];
      for (const link of picked) {
        if (Date.now() - ctx.started > RUN_BUDGET_MS) break;
        const parsed = parseFpiSectorFortnightly(await fetchText(link.url, nsdl)).map((r) => ({ ...r, fetched_at: new Date().toISOString() }));
        rows += await upsert(sb, "fpi_sector_fortnightly", parsed, "fortnight_end,sector");
        read.push(link.date);
        await sleep(800);
      }
      return { rows, reports: read, wrapped: read.length === picked.length };
    }
    case "week52": {
      const f = await latestFile((d) => `${ARCHIVE}/content/CM_52_wk_High_low_${ddmmyyyy(d)}.csv`);
      if (!f) return { rows: 0, note: "no file in the last week" };
      return { date: f.date, rows: await upsert(sb, "week52_levels", parseWeek52(f.text), "symbol,series") };
    }
    case "movers": {
      const api = async (path: string) => {
        const json = await fetchJson(`https://www.nseindia.com/api/${path}`);
        await sleep(600);
        return json;
      };
      const bands = await api("live-analysis-price-band-hitter");
      const preOpen = parsePreOpen(await api("market-data-pre-open?key=FO"));
      const byChange = [...preOpen.movers].sort((a, b) => (b.change_pct ?? 0) - (a.change_pct ?? 0));
      const breadth = parseBreadth(await api("live-analysis-stocksTraded"));
      const lists = [
        { kind: "most_active_value", ...parseMovers(await api("live-analysis-most-active-securities?index=value"), "value") },
        { kind: "volume_gainers", ...parseMovers(await api("live-analysis-volume-gainers"), "volume") },
        { kind: "gainers", ...parseVariations(await api("live-analysis-variations?index=gainers")) },
        // NSE's own spelling.
        { kind: "losers", ...parseVariations(await api("live-analysis-variations?index=loosers")) },
        { kind: "week52_high", ...parseWeek52Live(await api("live-analysis-52Week?index=high")) },
        { kind: "week52_low", ...parseWeek52Live(await api("live-analysis-52Week?index=low")) },
        { kind: "upper_circuit", ...parseBandHitters(bands, "upper") },
        { kind: "lower_circuit", ...parseBandHitters(bands, "lower") },
      ];
      const now = new Date().toISOString();
      // An empty list is NSE between sessions, not a market with no movers: keep
      // the last good snapshot rather than overwrite it with nothing.
      const risers = byChange.slice(0, 15);
      const fallers = byChange.slice(Math.max(risers.length, byChange.length - 15)).reverse();
      const snapshots: { kind: string; as_of: string | null; payload: unknown }[] = [
        ...lists.filter((l) => l.movers.length > 0).map((l) => ({ kind: l.kind, as_of: l.as_of, payload: l.movers })),
        ...(preOpen.movers.length > 0
          ? [{ kind: "pre_open_fo", as_of: preOpen.as_of, payload: { ...preOpen, movers: [...risers, ...fallers] } }]
          : []),
        ...(breadth ? [{ kind: "breadth", as_of: breadth.as_of, payload: breadth }] : []),
      ];
      const nse = parseMarketStatus(await api("marketStatus"));
      const status = { ...nse, gift_nifty: await giftNifty(sb, nse.gift_nifty, today) };
      // India VIX from NSE itself, for the price feed and the header strip; a failure here never costs the rest.
      const vix = await api("allIndices").then(parseVix).catch(() => null);
      if (status.gift_nifty || status.nifty) snapshots.push({ kind: "market_status", as_of: status.gift_nifty?.as_of ?? status.nifty?.as_of ?? null, payload: { ...status, vix } });
      const rows = snapshots.map((s) => ({ ...s, fetched_at: now }));
      return { rows: await upsert(sb, "market_snapshots", rows, "kind"), kinds: rows.map((r) => r.kind) };
    }
    // GIFT Nifty alone, for its evening session: one call to NSE IX. The Nifty and VIX beside it stay as
    // the last movers run stored them.
    case "gift_nifty": {
      const quote = parseGiftNiftyFutures(await fetchJson(NSE_IX_RATES_URL), today);
      if (!quote) throw new Error("gift_nifty: NSE IX gave no Nifty future with a price");
      const { data, error } = await sb.from("market_snapshots").select("payload").eq("kind", "market_status").maybeSingle();
      if (error) throw new Error(`gift_nifty: stored snapshot read failed: ${error.message}`);
      const payload = withGiftNifty((data?.payload as MarketStatus | undefined) ?? null, quote);
      if (!payload) return { rows: 0, as_of: quote.as_of, note: "no newer quote than the stored one" };
      return { rows: await upsert(sb, "market_snapshots", [{ kind: "market_status", as_of: quote.as_of, payload, fetched_at: new Date().toISOString() }], "kind"), as_of: quote.as_of };
    }
    case "securities": {
      // Every NSE-listed security, for the lighter stock pages. Both lists or
      // neither: a half-written table would drop names from pages already built.
      const main = parseSecurities(await fetchText(EQUITY_LIST_URL), "main");
      const sme = parseSecurities(await fetchText(SME_LIST_URL), "sme");
      if (main.length < 1000 || sme.length < 100) throw new Error(`securities: only ${main.length} main-board and ${sme.length} SME rows parsed`);
      const now = new Date().toISOString();
      const rows = [...new Map([...main, ...sme].map((r) => [r.symbol, { ...r, updated_at: now }])).values()];
      return { main: main.length, sme: sme.length, upserted: await upsert(sb, "nse_securities", rows, "symbol") };
    }
    case "constituents": {
      const counts: Record<string, number | string> = {};
      for (const [index, file] of Object.entries(CONSTITUENT_FILES)) {
        try {
          const rows = parseConstituents(await fetchText(`https://www.niftyindices.com/IndexConstituent/${file}`, { "User-Agent": NSE_HEADERS["User-Agent"] }), index)
            .map((r) => ({ ...r, as_of: today }));
          if (rows.length === 0) { counts[index] = "empty"; continue; }
          await sb.from("index_constituents").delete().eq("index_name", index);
          counts[index] = await upsert(sb, "index_constituents", rows, "index_name,symbol");
        } catch (e) {
          counts[index] = e instanceof NotFound ? "not found" : (e as Error).message;
        }
        await sleep(700);
      }
      return counts;
    }
    case "market_activity": {
      if (body.backfill) return await backfill(ctx, dataset, Math.ceil((Date.now() - Date.parse(ACTIVITY_SINCE)) / 86_400_000), 110, marketActivityFor(ctx));
      // The last few sessions again each run: the day's file appears in the evening, and a missed run is made good.
      let rows = 0;
      for (const date of weekdaysBack(today, 4)) {
        try { rows += await marketActivityFor(ctx)(date); } catch (e) { if (!(e instanceof NotFound)) throw e; }
        await sleep(600);
      }
      return { rows };
    }
    case "index_months":
      return await indexMonths(ctx);
    case "index_weights": {
      for (const url of weightUrls(today)) {
        const zip = await fetchBytes(url);
        await sleep(700);
        if (!isZip(zip)) continue;
        // Both are read before either is stored, so the two always show the same month.
        const parsed = await Promise.all(Object.entries(WEIGHT_FILES).map(async ([index, file]) => parseIndexWeights(await unzipFile(zip, file), index)));
        const rows = parsed.flat();
        const stored = await upsert(sb, "index_weights", rows, "index_name,symbol");
        // A stock that left an index still carries an earlier month.
        const { error } = await sb.from("index_weights").delete().lt("as_of", rows[0].as_of);
        if (error) throw new Error(`index_weights: ${error.message}`);
        return { as_of: rows[0].as_of, rows: stored };
      }
      throw new Error("index_weights: no file for the last three months");
    }
    case "surveillance": {
      // The ban list is published the evening before the trade date it applies to.
      const tomorrow = new Date(`${today}T00:00:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate() + 3);
      let ban: ReturnType<typeof parseFoBan> = [];
      for (const date of weekdaysBack(tomorrow.toISOString().slice(0, 10), 6)) {
        try { ban = parseFoBan(await fetchText(`${ARCHIVE}/archives/fo/sec_ban/fo_secban_${ddmmyyyy(date)}.csv`)); break; } catch (e) { if (!(e instanceof NotFound)) throw e; }
        await sleep(500);
      }
      const asm = parseAsm(await fetchJson("https://www.nseindia.com/api/reportASM"));
      await sleep(1000);
      const gsm = parseGsm(await fetchJson("https://www.nseindia.com/api/reportGSM"));
      const flags = [...new Map([...ban, ...asm, ...gsm].map((f) => [`${f.symbol}|${f.flag}`, f])).values()];
      if (flags.length === 0) return { rows: 0, note: "nothing listed - kept the previous flags" };
      await sb.from("surveillance_flags").delete().neq("symbol", "");
      return { rows: await upsert(sb, "surveillance_flags", flags, "symbol,flag"), ban: ban.length, asm: asm.length, gsm: gsm.length };
    }
    case "mwpl": {
      // Combined OI against the market-wide position limit, published each evening
      // for that trade date. The ban list says who is in; this says who is close.
      for (const date of weekdaysBack(today, 6)) {
        try {
          const rows = parseCombineOi(await unzipFirstFile(await fetchBytes(`${ARCHIVE}/archives/nsccl/mwpl/combineoi_${ddmmyyyy(date)}.zip`)));
          if (rows.length === 0) continue;
          const asOf = rows[0].as_of;
          const written = await upsert(sb, "fo_mwpl", rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), "symbol");
          // Stocks that left the F&O segment drop out rather than showing a stale figure.
          await sb.from("fo_mwpl").delete().lt("as_of", asOf);
          return { date: asOf, rows: written, in_ban: rows.filter((r) => /no fresh/i.test(r.limit_next_day ?? "")).length, above_80: rows.filter((r) => r.utilisation_pct >= 80).length };
        } catch (e) {
          if (!(e instanceof NotFound) && !/not a zip/.test((e as Error).message)) throw e;
        }
        await sleep(500);
      }
      return { rows: 0, note: "no combined OI file in the last week - kept the previous figures" };
    }
    case "oi_spurts": {
      const rows = parseOiSpurts(await fetchJson("https://www.nseindia.com/api/live-analysis-oi-spurts-underlyings"));
      if (rows.length === 0) return { rows: 0, note: "empty report - kept the previous figures" };
      const written = await upsert(sb, "fo_oi_spurts", rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), "symbol");
      await sb.from("fo_oi_spurts").delete().lt("trade_date", rows[0].trade_date);
      return { date: rows[0].trade_date, rows: written };
    }
    case "sast":
    case "announcements": {
      // Both take a date window (default two days; `days` widens it for a backfill).
      // The announcements window is 700+ rows a day, so it is not asked for more than a week.
      const days = Math.min(Math.max(Number(body.days) || 2, 1), 7);  // NSE serves its bot page to the edge function for SAST windows past ~7 days (12 Dec 2026).
      const range = `from_date=${ddmmyyyyDash(daysAgo(days - 1))}&to_date=${ddmmyyyyDash(today)}`;
      if (dataset === "sast") {
        const rows = parseSast(await fetchJson(`https://www.nseindia.com/api/corporate-sast-reg29?index=equities&${range}`))
          .map((r) => ({ ...r, fetched_at: new Date().toISOString() }));
        return { rows: await upsert(sb, "nse_sast_disclosures", rows, "application_no,acquirer_name"), days };
      }
      const rows = parseAnnouncementsJson(await fetchJson(`https://www.nseindia.com/api/corporate-announcements?index=equities&${range}`));
      // Sets symbol on rows the RSS sync wrote without one, and adds filings the feed has not carried yet.
      return { rows: await upsert(sb, "nse_announcements", rows, "attachment_url"), days };
    }
    case "large_holders":
      return await syncLargeHolders(ctx, today, body.since);
    case "credit_ratings": {
      const securities = await allPages<{ symbol: string; name: string; isin: string | null }>((from, to) =>
        sb.from("nse_securities").select("symbol,name,isin").order("symbol").range(from, to));
      const rows = parseCreditRatings(await fetchJson("https://www.nseindia.com/api/corporate-credit-rating?index=equities"), ratingSymbolLookup(securities))
        .map((r) => ({ ...r, fetched_at: new Date().toISOString() }));
      return { rows: await upsert(sb, "nse_credit_ratings", rows, "app_id,isin"), matched: rows.filter((r) => r.symbol).length };
    }
    case "etfs": {
      const rows = parseEtfs(await fetchJson("https://www.nseindia.com/api/etf")).map((r) => ({ ...r, updated_at: new Date().toISOString() }));
      if (rows.length < 50) return { rows: 0, note: `only ${rows.length} ETFs parsed - kept the previous board` };
      const written = await upsert(sb, "nse_etfs", rows, "symbol");
      // A fund delisted or merged away drops off instead of showing a stale price.
      await sb.from("nse_etfs").delete().lt("updated_at", new Date(Date.now() - 3 * 86_400_000).toISOString());
      return { rows: written, with_nav: rows.filter((r) => r.nav !== null).length, listed: await syncEtfList(sb) };
    }
    case "bonds":
      return await syncBonds(sb);
    case "trusts": {
      const from = typeof body.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.from) ? body.from : null;
      return await syncTrusts(sb, today, from, { fetchText, fetchJson, upsert, isMissing: (e) => e instanceof NotFound });
    }
    case "site_index":
      return await syncSiteIndex(sb);
    case "daily_edition": {
      // The /daily pages. Flows, deals and filings arrive hours after prices, so the last
      // sessions are worked out again on every run; `since` reaches further back by hand.
      const since = typeof body.since === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.since) ? body.since : daysAgo(DAILY_EDITION_DAYS);
      const { data, error } = await sb.rpc("refresh_daily_editions", { p_since: since });
      if (error) throw new Error(`refresh_daily_editions: ${error.message}`);
      return { rows: data as number, since };
    }
    case "lot_sizes": {
      const rows = parseLotSizes(await fetchText(`${ARCHIVE}/content/fo/fo_mktlots.csv`)).map((r) => ({ ...r, as_of: today }));
      return { rows: await upsert(sb, "fo_lot_sizes", [...new Map(rows.map((r) => [r.symbol, r])).values()], "symbol") };
    }
    case "calendar": {
      // BSE's CDN has refused this runtime outright since 24 Sep 2026 (403 to Deno and curl,
      // 200 to Node on the same host), so BSE rows come only from jobs/host-fetch.sh (twice a
      // day), which posts them as body.bse. A call without them (the cron's plain
      // `calendar` pass) refreshes the NSE half and leaves the BSE rows as they are.
      const nse = parseNseEventCalendar(body.nse ?? await fetchJson("https://www.nseindia.com/api/event-calendar"));
      const bse = body.bse === undefined ? [] : parseBseResultsCalendar(body.bse, await bseCodes(sb));
      const rows = [...new Map([...nse, ...bse].map((e) => [e.event_key, e])).values()];
      await sb.from("corporate_calendar").delete().lt("event_date", daysAgo(60));
      return { rows: await upsert(sb, "corporate_calendar", rows, "event_key"), nse: nse.length, bse: bse.length };
    }
    case "macro_ingest": {
      const rows = (Array.isArray(body.rows) ? body.rows : []).filter((r): r is MacroMonthly =>
        typeof r === "object" && r !== null && MACRO_SERIES.has((r as MacroMonthly).series) &&
        /^\d{4}-\d{2}-01$/.test(String((r as MacroMonthly).period)) && Number.isFinite(Number((r as MacroMonthly).value)))
        .map((r) => ({ series: r.series, period: r.period, value: Number(r.value), change_pct: r.change_pct === null ? null : Number(r.change_pct), source: "mospi", fetched_at: new Date().toISOString() }));
      return { rows: await upsert(sb, "macro_monthly", rows, "series,period,source") };
    }
    default:
      throw new Error(`unknown dataset "${dataset}"`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const dataset = typeof body.dataset === "string" ? body.dataset : "";
  const ctx: Ctx = { sb: createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), started: Date.now() };
  try {
    const result = await run(ctx, dataset, body);
    return json({ ok: true, dataset, backfill: !!body.backfill, ...result });
  } catch (e) {
    return json({ ok: false, dataset, error: (e as Error).message }, 502);
  }
});
