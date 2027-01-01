// NSE and BSE end-of-day files and market JSON, read into rows for storage.
// Every source here was captured 2026-09-11 (src/test/fixtures/nse-market/):
//
//   ind_close_all_DDMMYYYY.csv          every NSE index: OHLC, P/E, P/B, dividend yield
//   fao_participant_oi_DDMMYYYY.csv     F&O open interest by client, DII, FII, Pro
//   sec_bhavdata_full_DDMMYYYY.csv      every NSE security: OHLC, volume, delivery
//   BhavCopy_BSE_CM_..._YYYYMMDD.CSV    every BSE security (UDiFF layout)
//   /api/corporate-pledgedata           promoter pledges, all companies
//   /api/historicalOR/bulk-block-short-deals   bulk, block and short-selling deals
//   /api/ipo-current-issue, all-upcoming-issues, public-past-issues
//   CM_52_wk_High_low_DDMMYYYY.csv      52-week highs and lows adjusted for corporate actions
//   /api/live-analysis-*                most active by value, volume gainers
//   niftyindices ind_*list.csv          index constituents
//   fo_secban_DDMMYYYY.csv, /api/reportASM, /api/reportGSM, fo_mktlots.csv
//
// Pure: no fetch, no Deno APIs. sync-market-data does the I/O.

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim();
  return s && s !== "-" ? s : null;
};

/** "12,479.22", "(227.13)", ".2", "-.44", "2.1386919E7" -> a number; "-", "" -> null. */
export function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = str(v);
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/[(),\s]/g, "").replace(/^Rs\.?/i, "");
  if (!/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

const UNIT: Record<string, number> = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, cr: 1e7, crore: 1e7 };

/**
 * NSE's figures with units ("153.13 L" -> 15,313,000; "6,453.11 Cr" -> 64,531,100,000), as of
 * December 2026; a bare number (the older format) is multiplied by `plain`, the unit it was sent in.
 */
export function scaled(v: unknown, plain = 1): number | null {
  const m = typeof v === "string" ? v.trim().match(/^(.*?\d)\s*(k|l|lakhs?|lac|cr|crore)\.?$/i) : null;
  if (m) {
    const n = num(m[1]);
    return n == null ? null : n * UNIT[m[2].toLowerCase()];
  }
  const n = num(v);
  return n == null ? null : n * plain;
}

/** Rupees in crore from a unit figure, or from a bare number sent in `plain` rupees. */
const crore = (v: unknown, plain = 1): number | null => {
  const r = scaled(v, plain);
  return r == null || r === 0 ? null : r / 1e7;
};

/** "10-09-2026", "10-Sep-2026", "10-SEP-2026", "Sep 10, 2026", "2026-09-10" -> "2026-09-10". */
export function isoDate(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ](\d{4})/.exec(s);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`;
  m = /^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})/.exec(s);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${MONTHS[m[1].toLowerCase()]}-${m[2].padStart(2, "0")}`;
  return null;
}

/** "11-Sep-2026 16:31:22" (IST) -> ISO timestamp. */
export function istTimestamp(v: unknown): string | null {
  const date = isoDate(v);
  if (!date) return null;
  const t = /(\d{2}):(\d{2})(?::(\d{2}))?/.exec(str(v) ?? "");
  const ms = Date.parse(`${date}T${t?.[1] ?? "00"}:${t?.[2] ?? "00"}:${t?.[3] ?? "00"}+05:30`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** CSV lines to cells, honouring quotes; cells trimmed. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
      } else if (ch === "," && !quoted) { cells.push(cur.trim()); cur = ""; } else cur += ch;
    }
    cells.push(cur.trim());
    rows.push(cells);
  }
  return rows;
}

/** Rows of a CSV as objects keyed by its header (header names trimmed). */
function records(text: string, headerMatch: (cells: string[]) => boolean): Record<string, string>[] {
  const rows = csvRows(text);
  const h = rows.findIndex(headerMatch);
  if (h === -1) return [];
  const header = rows[h].map((c) => c.trim());
  return rows.slice(h + 1).map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

// ---------------------------------------------------------------------------
// Index valuation
// ---------------------------------------------------------------------------

export type IndexValuation = {
  index_name: string; trade_date: string;
  open: number | null; high: number | null; low: number | null; close: number | null;
  change_pct: number | null; volume: number | null; turnover_cr: number | null;
  pe: number | null; pb: number | null; div_yield: number | null;
};

export function parseIndexCloseAll(csv: string): IndexValuation[] {
  return records(csv, (c) => c[0] === "Index Name").flatMap((r) => {
    const trade_date = isoDate(r["Index Date"]);
    const index_name = str(r["Index Name"]);
    if (!trade_date || !index_name) return [];
    return [{
      index_name, trade_date,
      open: num(r["Open Index Value"]), high: num(r["High Index Value"]), low: num(r["Low Index Value"]), close: num(r["Closing Index Value"]),
      change_pct: num(r["Change(%)"]), volume: num(r["Volume"]), turnover_cr: num(r["Turnover (Rs. Cr.)"]),
      pe: num(r["P/E"]), pb: num(r["P/B"]), div_yield: num(r["Div Yield"]),
    }];
  });
}

// ---------------------------------------------------------------------------
// Participant-wise open interest
// ---------------------------------------------------------------------------

export type ParticipantOi = {
  trade_date: string; client_type: string;
  fut_idx_long: number | null; fut_idx_short: number | null; fut_stk_long: number | null; fut_stk_short: number | null;
  opt_idx_call_long: number | null; opt_idx_put_long: number | null; opt_idx_call_short: number | null; opt_idx_put_short: number | null;
  opt_stk_call_long: number | null; opt_stk_put_long: number | null; opt_stk_call_short: number | null; opt_stk_put_short: number | null;
  total_long: number | null; total_short: number | null;
};

const PARTICIPANT_COLUMNS: [keyof ParticipantOi, string][] = [
  ["fut_idx_long", "Future Index Long"], ["fut_idx_short", "Future Index Short"],
  ["fut_stk_long", "Future Stock Long"], ["fut_stk_short", "Future Stock Short"],
  ["opt_idx_call_long", "Option Index Call Long"], ["opt_idx_put_long", "Option Index Put Long"],
  ["opt_idx_call_short", "Option Index Call Short"], ["opt_idx_put_short", "Option Index Put Short"],
  ["opt_stk_call_long", "Option Stock Call Long"], ["opt_stk_put_long", "Option Stock Put Long"],
  ["opt_stk_call_short", "Option Stock Call Short"], ["opt_stk_put_short", "Option Stock Put Short"],
  ["total_long", "Total Long Contracts"], ["total_short", "Total Short Contracts"],
];

/** The file's title carries the date ("... as on Sep 10, 2026"). */
export function parseParticipantOi(csv: string): ParticipantOi[] {
  const title = /as on ([A-Za-z]{3}[a-z]* \d{1,2}, \d{4})/.exec(csv)?.[1];
  const trade_date = title ? isoDate(title) : null;
  if (!trade_date) return [];
  return records(csv, (c) => c[0] === "Client Type").flatMap((r) => {
    const client_type = str(r["Client Type"]);
    if (!client_type) return [];
    const row = { trade_date, client_type: client_type === "TOTAL" ? "Total" : client_type } as ParticipantOi;
    for (const [key, col] of PARTICIPANT_COLUMNS) (row as Record<string, unknown>)[key] = num(r[col]);
    return [row];
  });
}

export type MarketActivity = { trade_date: string; value_cr: number; quantity_lakh: number | null; trades: number | null; market_cap_cr: number | null };

/** The totals at the top of NSE's market activity file (MADDMMYY.csv). Null when the day or its traded value is missing. */
export function parseMarketActivity(csv: string): MarketActivity | null {
  const head = csv.slice(0, 2_000);
  const figure = (label: string) => num(new RegExp(`^,\\s*${label}[^,]*,\\s*([\\d.]+(?:E[+-]?\\d+)?)`, "mi").exec(head)?.[1]);
  // The file of 5 December 2019 was saved again by hand and writes its day "5-Dec-19".
  const day = /^,\s*(\d{1,2}-[A-Za-z]{3}-)(?:20)?(\d{2})\b/m.exec(head);
  const trade_date = day ? isoDate(`${day[1]}20${day[2]}`) : null;
  const value_cr = figure("Traded Value");
  // The Diwali session of 1 November 2024 came with a total market value of 0.
  const market_cap_cr = figure("Total Market Capitalisation") || null;
  if (!trade_date || !value_cr) return null;
  return { trade_date, value_cr, quantity_lakh: figure("Traded Quantity"), trades: figure("Number of Trades"), market_cap_cr };
}

// ---------------------------------------------------------------------------
// Daily prices
// ---------------------------------------------------------------------------

export type EodRow = {
  symbol: string; exchange: "NSE" | "BSE"; series: string; trade_date: string;
  prev_close: number | null; open: number | null; high: number | null; low: number | null; close: number | null;
  volume: number | null; turnover_lacs: number | null; trades: number | null;
  deliv_qty: number | null; deliv_pct: number | null;
};

/** Equity-board series; debt, ETF-settled and derivative-settled series are left out. */
export const EQUITY_SERIES = new Set(["EQ", "BE", "BZ", "SM", "ST", "IQ"]);

/** NSE's sec_bhavdata_full: every security with delivery figures. */
export function parseNseBhavdataFull(csv: string, series: Set<string> = EQUITY_SERIES): EodRow[] {
  const seen = new Set<string>();
  return records(csv, (c) => c[0] === "SYMBOL").flatMap((r) => {
    const symbol = str(r.SYMBOL);
    const s = str(r.SERIES);
    const trade_date = isoDate(r.DATE1);
    if (!symbol || !s || !trade_date || !series.has(s) || seen.has(`${symbol}|${s}|${trade_date}`)) return [];
    seen.add(`${symbol}|${s}|${trade_date}`);
    return [{
      symbol, exchange: "NSE" as const, series: s, trade_date,
      prev_close: num(r.PREV_CLOSE), open: num(r.OPEN_PRICE), high: num(r.HIGH_PRICE), low: num(r.LOW_PRICE), close: num(r.CLOSE_PRICE),
      volume: num(r.TTL_TRD_QNTY), turnover_lacs: num(r.TURNOVER_LACS), trades: num(r.NO_OF_TRADES),
      deliv_qty: num(r.DELIV_QTY), deliv_pct: num(r.DELIV_PER),
    }];
  });
}

/**
 * BSE's UDiFF bhavcopy, for the scrips we track: `symbolOf` maps a BSE scrip
 * code to our NSE symbol, so a stock's two exchanges share one symbol.
 */
export function parseBseBhavcopy(csv: string, symbolOf: Map<string, string>): EodRow[] {
  const seen = new Set<string>();
  return records(csv, (c) => c[0] === "TradDt").flatMap((r) => {
    const symbol = symbolOf.get(str(r.FinInstrmId) ?? "");
    const trade_date = isoDate(r.TradDt);
    // One row per stock and day: a repeated key in one upsert rejects the whole batch.
    if (!symbol || !trade_date || seen.has(`${symbol}|${trade_date}`)) return [];
    seen.add(`${symbol}|${trade_date}`);
    const turnover = num(r.TtlTrfVal);
    return [{
      symbol, exchange: "BSE" as const, series: str(r.SctySrs) ?? "", trade_date,
      prev_close: num(r.PrvsClsgPric), open: num(r.OpnPric), high: num(r.HghPric), low: num(r.LwPric), close: num(r.ClsPric),
      volume: num(r.TtlTradgVol), turnover_lacs: turnover === null ? null : turnover / 1e5, trades: num(r.TtlNbOfTxsExctd),
      deliv_qty: null, deliv_pct: null,
    }];
  });
}

// ---------------------------------------------------------------------------
// Promoter pledges
// ---------------------------------------------------------------------------

export type PledgeRow = {
  company: string; shp_date: string; broadcast_at: string | null;
  promoter_pct: number | null; pledged_shares: number | null; promoter_shares: number | null; total_shares: number | null;
  pledged_pct_of_promoter: number | null; pledged_pct_of_total: number | null;
};

/** Pledges by company (the API names companies, not symbols; the sync resolves them). */
export function parsePledges(raw: unknown): PledgeRow[] {
  const rows = isRecord(raw) && Array.isArray(raw.data) ? raw.data : [];
  const out = new Map<string, PledgeRow>();
  for (const r of rows.filter(isRecord)) {
    const company = str(r.comName);
    const shp_date = isoDate(r.shp);
    if (!company || !shp_date) continue;
    // totPromoterShares is the promoters' own encumbered shares. numSharesPledged
    // is every share pledged in the depositories by anyone (mostly broker margin
    // pledges): reading it as the promoter pledge put Reliance at 2.6%, L&T at
    // 190% and Zee at 714% of promoter holding until September 2026.
    const pledged = num(r.totPromoterShares);
    const promoter = num(r.totPromoterHolding);
    const row: PledgeRow = {
      company, shp_date, broadcast_at: istTimestamp(r.broadcastDt),
      promoter_pct: num(r.percPromoterHolding), pledged_shares: pledged, promoter_shares: promoter, total_shares: num(r.totIssuedShares),
      pledged_pct_of_promoter: num(r.percPromoterShares) ?? (pledged !== null && promoter ? (pledged / promoter) * 100 : null),
      pledged_pct_of_total: num(r.percTotShares),
    };
    // The latest disclosure for a quarter wins.
    const key = `${company}|${shp_date}`;
    const prev = out.get(key);
    if (!prev || (row.broadcast_at ?? "") > (prev.broadcast_at ?? "")) out.set(key, row);
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// Bulk, block and short-selling deals
// ---------------------------------------------------------------------------

export type DealKind = "bulk" | "block" | "short";
export type Deal = {
  deal_key: string; trade_date: string; kind: DealKind; symbol: string; company: string | null;
  client: string | null; side: "buy" | "sell" | null; quantity: number | null; price: number | null; remarks: string | null;
};

/** Names arrive padded or double-spaced from the API and the CSV alike; one spelling keeps the key stable. */
const cleanName = (v: unknown): string | null => str(v)?.replace(/\s+/g, " ") ?? null;

/** Deals carry no id of their own; the key is every field that tells two apart. */
export function dealKey(d: Pick<Deal, "trade_date" | "kind" | "symbol" | "client" | "side" | "quantity" | "price">): string {
  return [d.trade_date, d.kind, d.symbol, d.client ?? "", d.side ?? "", d.quantity ?? "", d.price ?? ""].join("|");
}

/**
 * One deal from either source: the capped historical API (parseDeals) or NSE's
 * complete daily bulk.csv / block.csv (sync-bhavcopy). Both go through here so
 * the same deal gets the same deal_key.
 */
export function buildDeal(kind: DealKind, f: {
  date: unknown; symbol: unknown; company: unknown; client: unknown; side: unknown; quantity: unknown; price: unknown; remarks?: unknown;
}): Deal | null {
  const trade_date = isoDate(f.date);
  const symbol = str(f.symbol);
  if (!trade_date || !symbol) return null;
  const sideRaw = str(f.side)?.toUpperCase();
  const side = sideRaw === "BUY" ? "buy" : sideRaw === "SELL" ? "sell" : null;
  const deal: Omit<Deal, "deal_key"> = {
    trade_date, kind, symbol, company: cleanName(f.company), client: cleanName(f.client), side,
    quantity: num(f.quantity), price: num(f.price), remarks: str(f.remarks),
  };
  return { ...deal, deal_key: dealKey(deal) };
}

/**
 * A row of NSE's daily bulk.csv / block.csv:
 * Date, Symbol, Security Name, Client Name, Buy/Sell, Quantity Traded, Trade Price / Wght. Avg. Price[, Remarks].
 */
export function dealFromCsvCells(kind: "bulk" | "block", c: string[]): Deal | null {
  return buildDeal(kind, { date: c[0], symbol: c[1], company: c[2], client: c[3], side: c[4], quantity: c[5], price: c[6], remarks: c[7] });
}

export function parseDeals(raw: unknown, kind: DealKind): Deal[] {
  const rows = isRecord(raw) && Array.isArray(raw.data) ? raw.data : [];
  const out = new Map<string, Deal>();
  for (const r of rows.filter(isRecord)) {
    const short = kind === "short";
    const deal = short
      ? buildDeal(kind, { date: r.SS_DATE, symbol: r.SS_SYMBOL, company: r.SS_NAME, client: null, side: "SELL", quantity: r.SS_QTY, price: null })
      : buildDeal(kind, { date: r.BD_DT_DATE, symbol: r.BD_SYMBOL, company: r.BD_SCRIP_NAME, client: r.BD_CLIENT_NAME, side: r.BD_BUY_SELL, quantity: r.BD_QTY_TRD, price: r.BD_TP_WATP, remarks: r.BD_REMARKS });
    if (deal) out.set(deal.deal_key, deal);
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// IPOs as NSE lists them
// ---------------------------------------------------------------------------

export type NseIpo = {
  symbol: string; company: string; series: string | null; status: "open" | "upcoming" | "closed" | "listed";
  issue_start: string | null; issue_end: string | null; price_band_min: number | null; price_band_max: number | null;
  issue_size_shares: number | null; shares_bid: number | null; subscription_times: number | null;
  issue_price: number | null; listing_date: string | null;
};

/** "Rs.40 to Rs.43" -> [40, 43]; "Rs.100" -> [100, 100]. */
export function priceRange(v: unknown): [number | null, number | null] {
  const nums = (str(v) ?? "").match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (nums.length === 0) return [null, null];
  return [Math.min(...nums), Math.max(...nums)];
}

/**
 * The exchange's own record of each IPO: current (with subscription so far),
 * upcoming, and past issues. A symbol seen in several lists keeps the most
 * current view.
 */
export function parseNseIpos(current: unknown, upcoming: unknown, past: unknown, today: string): NseIpo[] {
  const out = new Map<string, NseIpo>();
  const lifecycle = (start: string | null, end: string | null): NseIpo["status"] =>
    start && start > today ? "upcoming" : end && end < today ? "closed" : "open";
  for (const r of (Array.isArray(past) ? past : []).filter(isRecord)) {
    const symbol = str(r.symbol);
    const company = str(r.company);
    if (!symbol || !company) continue;
    const [lo, hi] = priceRange(r.priceRange);
    const listing_date = isoDate(r.listingDate);
    const issue_end = isoDate(r.ipoEndDate);
    out.set(symbol, {
      symbol, company, series: str(r.securityType), status: listing_date && listing_date <= today ? "listed" : lifecycle(isoDate(r.ipoStartDate), issue_end),
      issue_start: isoDate(r.ipoStartDate), issue_end, price_band_min: lo, price_band_max: hi,
      issue_size_shares: null, shares_bid: null, subscription_times: null, issue_price: num(r.issuePrice), listing_date,
    });
  }
  for (const list of [upcoming, current]) {
    for (const r of (Array.isArray(list) ? list : []).filter(isRecord)) {
      const symbol = str(r.symbol);
      const company = str(r.companyName);
      if (!symbol || !company || (r.category !== undefined && str(r.category) !== "Total")) continue;
      const [lo, hi] = priceRange(r.issuePrice);
      const issue_start = isoDate(r.issueStartDate);
      const issue_end = isoDate(r.issueEndDate);
      const prev = out.get(symbol);
      out.set(symbol, {
        symbol, company, series: str(r.series), status: lifecycle(issue_start, issue_end),
        issue_start, issue_end, price_band_min: lo, price_band_max: hi,
        issue_size_shares: num(r.issueSize) ?? num(r.noOfSharesOffered),
        shares_bid: num(r.noOfsharesBid) ?? prev?.shares_bid ?? null,
        subscription_times: num(r.noOfTime) ?? prev?.subscription_times ?? null,
        issue_price: prev?.issue_price ?? null, listing_date: prev?.listing_date ?? null,
      });
    }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// 52-week levels, movers, constituents, lot sizes
// ---------------------------------------------------------------------------

export type Week52 = { symbol: string; series: string; adj_high: number | null; high_date: string | null; adj_low: number | null; low_date: string | null; as_of: string | null };

/** Adjusted for bonuses, splits and rights; "Effective for 11-Sep-2026" dates the file. */
export function parseWeek52(csv: string): Week52[] {
  const as_of = isoDate(/Effective for ([0-9A-Za-z-]+)/.exec(csv)?.[1]);
  return records(csv, (c) => c[0] === "SYMBOL").flatMap((r) => {
    const symbol = str(r.SYMBOL);
    const series = str(r.SERIES);
    if (!symbol || !series || !EQUITY_SERIES.has(series)) return [];
    return [{ symbol, series, adj_high: num(r.Adjusted_52_Week_High), high_date: isoDate(r["52_Week_High_Date"]), adj_low: num(r.Adjusted_52_Week_Low), low_date: isoDate(r["52_Week_Low_DT"]), as_of }];
  });
}

export type Mover = { symbol: string; name: string | null; price: number | null; change_pct: number | null; value_cr: number | null; volume: number | null; volume_vs_week: number | null };

/** Most active by traded value, or the day's volume gainers, compact. */
export function parseMovers(raw: unknown, kind: "value" | "volume"): { as_of: string | null; movers: Mover[] } {
  const d = isRecord(raw) ? raw : {};
  const rows = Array.isArray(d.data) ? d.data.filter(isRecord) : [];
  return {
    as_of: istTimestamp(d.timestamp) ?? null,
    movers: rows.flatMap((r) => {
      const symbol = str(r.symbol);
      if (!symbol) return [];
      return [kind === "value"
        ? { symbol, name: null, price: num(r.lastPrice), change_pct: num(r.pChange), value_cr: crore(r.totalTradedValuecsv) ?? crore(r.totalTradedValue), volume: num(r.totalTradedVolumecsv) ?? scaled(r.totalTradedVolume), volume_vs_week: null }
        : { symbol, name: str(r.companyName), price: num(r.ltp), change_pct: num(r.pChange), value_cr: crore(r.turnover, 1e5), volume: scaled(r.volume), volume_vs_week: num(r.week1volChange) }];
    }),
  };
}

type MoverList = { as_of: string | null; movers: Mover[] };
const jsonRows = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);
const mover = (symbol: string, m: Partial<Mover>): Mover =>
  ({ symbol, name: null, price: null, change_pct: null, value_cr: null, volume: null, volume_vs_week: null, ...m });

/** Top gainers or losers, all securities (api/live-analysis-variations). A bare turnover is in lakh. */
export function parseVariations(raw: unknown): MoverList {
  const all = isRecord(raw) && isRecord(raw.allSec) ? raw.allSec : {};
  return {
    as_of: istTimestamp(all.timestamp),
    movers: jsonRows(all.data).flatMap((r) => {
      const symbol = str(r.symbol);
      return symbol ? [mover(symbol, { price: num(r.ltp), change_pct: num(r.perChange), volume: scaled(r.trade_quantity), value_cr: crore(r.turnover, 1e5) })] : [];
    }),
  };
}

/** Stocks that set a new 52-week high or low today (api/live-analysis-52Week), both price buckets. */
export function parseWeek52Live(raw: unknown): MoverList {
  const d = isRecord(raw) ? raw : {};
  return {
    as_of: istTimestamp(d.timestamp),
    movers: [...jsonRows(d.dataLtpGreater20), ...jsonRows(d.dataLtpLess20)].flatMap((r) => {
      const symbol = str(r.symbol);
      return symbol ? [mover(symbol, { name: str(r.comapnyName), price: num(r.ltp), change_pct: num(r.pChange) })] : [];
    }),
  };
}

/** Upper or lower circuit hitters (api/live-analysis-price-band-hitter): bare volume in lakh shares, bare turnover in crore. */
export function parseBandHitters(raw: unknown, side: "upper" | "lower"): MoverList {
  const bySide = isRecord(raw) ? raw[side] : null;
  const all = isRecord(bySide) && isRecord(bySide.AllSec) ? bySide.AllSec : {};
  return {
    as_of: istTimestamp(all.timestamp),
    movers: jsonRows(all.data).flatMap((r) => {
      const symbol = str(r.symbol);
      const volume = num(r.totalTradedVolcsv) ?? scaled(r.totalTradedVol, 1e5);
      return symbol ? [mover(symbol, { price: num(r.ltp), change_pct: num(r.pChange), volume, value_cr: crore(r.turnovercsv) ?? crore(r.turnover, 1e7) })] : [];
    }),
  };
}

export type Breadth = { as_of: string | null; advances: number; declines: number; unchanged: number; total: number };

/** Advances and declines across every stock traded on NSE (api/live-analysis-stocksTraded). */
export function parseBreadth(raw: unknown): Breadth | null {
  const d = isRecord(raw) ? raw : {};
  const c = isRecord(d.total) && isRecord(d.total.count) ? d.total.count : null;
  const advances = num(c?.Advances), declines = num(c?.Declines), unchanged = num(c?.Unchange), total = num(c?.Total);
  if (advances == null || declines == null || unchanged == null || total == null) return null;
  return { as_of: istTimestamp(d.timestamp), advances, declines, unchanged, total };
}

export type IndexQuote = { last: number; change: number | null; change_pct: number | null; prev_close: number | null; as_of: string | null };

export type GiftNiftyQuote = { last: number; change: number | null; change_pct: number | null; expiry: string | null; as_of: string | null };

export type MarketStatus = {
  gift_nifty: GiftNiftyQuote | null;
  nifty: { last: number; change: number | null; change_pct: number | null; status: string | null; as_of: string | null } | null;
  /** From api/allIndices; absent on snapshots written before it was collected. */
  vix?: IndexQuote | null;
};

/**
 * India VIX from NSE's own index list (api/allIndices). Yahoo's ^INDIAVIX
 * stops short of the close: 16.55 against NSE's 16.68 on 27 Nov 2026.
 */
export function parseVix(raw: unknown): IndexQuote | null {
  const d = isRecord(raw) ? raw : {};
  const row = jsonRows(d.data).find((r) => /^india vix$/i.test(str(r.index) ?? str(r.indexSymbol) ?? ""));
  const last = num(row?.last);
  if (!row || last === null) return null;
  return { last, change: num(row.variation), change_pct: num(row.percentChange), prev_close: num(row.previousClose), as_of: istTimestamp(d.timestamp) };
}

/** GIFT Nifty's near-month future and the capital market's state (api/marketStatus). */
export function parseMarketStatus(raw: unknown): MarketStatus {
  const d = isRecord(raw) ? raw : {};
  const g = isRecord(d.giftnifty) ? d.giftnifty : null;
  const cm = jsonRows(d.marketState).find((m) => m.market === "Capital Market") ?? null;
  const giftLast = num(g?.LASTPRICE), niftyLast = num(cm?.last);
  return {
    gift_nifty: g && giftLast != null
      ? { last: giftLast, change: num(g.DAYCHANGE), change_pct: num(g.PERCHANGE), expiry: isoDate(g.EXPIRYDATE), as_of: istTimestamp(g.TIMESTMP) }
      : null,
    nifty: cm && niftyLast != null
      ? { last: niftyLast, change: num(cm.variation), change_pct: num(cm.percentChange), status: str(cm.marketStatus), as_of: istTimestamp(cm.tradeDate) }
      : null,
  };
}

/** NSE IX's own rates list: GIFT Nifty from the exchange it trades on. */
export const NSE_IX_RATES_URL = "https://www.nseix.com/api/market-rate?type=derivatives";

/**
 * GIFT Nifty's near-month future from NSE IX. NSE's marketStatus copies this
 * quote, and on 24 Dec 2026 began sending it with every field null. Contracts
 * come in no fixed order, and one that has not traded has "-" for a price.
 */
export function parseGiftNiftyFutures(raw: unknown, today: string): GiftNiftyQuote | null {
  const contracts = jsonRows(isRecord(raw) ? raw.data : null).flatMap((r) => {
    const last = num(r.LASTPRICE), expiry = isoDate(r.EXPIRYDATE);
    if (r.SYMBOL !== "NIFTY" || r.INSTRUMENTTYPE !== "FUTIDX" || last === null || !expiry || expiry < today) return [];
    return [{ last, change: num(r.DAYCHANGE), change_pct: num(r.PERCHANGE), expiry, as_of: istTimestamp(r.TIMESTMP) }];
  });
  return contracts.sort((a, b) => a.expiry.localeCompare(b.expiry))[0] ?? null;
}

/** Long enough for a weekend and a holiday; past it a kept quote would mislead more than a gap. */
const GIFT_NIFTY_KEEP_MS = 4 * 86_400_000;
const quoteTime = (q: GiftNiftyQuote): number => (q.as_of ? Date.parse(q.as_of) : 0);

/** The newest quote the sources gave, else the stored one while it is recent: a blank answer never erases a good quote. */
export function pickGiftNifty(fetched: (GiftNiftyQuote | null)[], stored: GiftNiftyQuote | null, now: number): GiftNiftyQuote | null {
  const [newest] = fetched.filter((q): q is GiftNiftyQuote => q !== null).sort((a, b) => quoteTime(b) - quoteTime(a));
  if (newest) return newest;
  return stored && now - quoteTime(stored) <= GIFT_NIFTY_KEEP_MS ? stored : null;
}

/** The stored market-status row with a newer GIFT Nifty quote in it, or null when the quote is no newer. */
export function withGiftNifty(stored: MarketStatus | null, quote: GiftNiftyQuote): MarketStatus | null {
  const held = stored?.gift_nifty ?? null;
  if (held && quoteTime(quote) <= quoteTime(held)) return null;
  return { ...(stored ?? { nifty: null }), gift_nifty: quote };
}

/** The 09:00-09:08 pre-open session (api/market-data-pre-open). Turnover is in rupees. */
export function parsePreOpen(raw: unknown): MoverList & { advances: number | null; declines: number | null; unchanged: number | null } {
  const d = isRecord(raw) ? raw : {};
  return {
    as_of: istTimestamp(d.timestamp),
    advances: num(d.advances),
    declines: num(d.declines),
    unchanged: num(d.unchanged),
    movers: jsonRows(d.data).flatMap((r) => {
      const m = isRecord(r.metadata) ? r.metadata : {};
      const symbol = str(m.symbol);
      const rupees = num(m.totalTurnover);
      return symbol ? [mover(symbol, { price: num(m.lastPrice), change_pct: num(m.pChange), volume: num(m.finalQuantity), value_cr: rupees == null ? null : rupees / 1e7 })] : [];
    }),
  };
}

export type Constituent = { index_name: string; symbol: string; company: string | null; industry: string | null; isin: string | null };

export function parseConstituents(csv: string, index_name: string): Constituent[] {
  return records(csv, (c) => c.includes("Symbol")).flatMap((r) => {
    const symbol = str(r.Symbol);
    // NSE parks a pending demerger or scheme as a "DUMMY<name>" row (DUMMYHEG,
    // DUMMYINGL1, 3 Oct 2026): not a tradable stock, so not a constituent.
    if (!symbol || /^DUMMY/i.test(symbol)) return [];
    return [{ index_name, symbol, company: str(r["Company Name"]), industry: str(r.Industry), isin: str(r["ISIN Code"]) }];
  });
}

export type LotSize = { symbol: string; underlying: string | null; lot_size: number };

/** The nearest month's lot size per F&O symbol (fo_mktlots.csv). */
export function parseLotSizes(csv: string): LotSize[] {
  return records(csv, (c) => c[0]?.toUpperCase().startsWith("UNDERLYING")).flatMap((r) => {
    const keys = Object.keys(r);
    const symbol = str(r[keys[1]]);
    const lot = keys.slice(2).map((k) => num(r[k])).find((n): n is number => n !== null);
    if (!symbol || symbol.toUpperCase() === "SYMBOL" || !lot) return [];
    return [{ symbol, underlying: str(r[keys[0]]), lot_size: lot }];
  });
}

// ---------------------------------------------------------------------------
// Surveillance: F&O ban, ASM, GSM
// ---------------------------------------------------------------------------

export type SurveillanceFlag = { symbol: string; flag: "fo_ban" | "asm_long" | "asm_short" | "gsm"; stage: string | null; detail: string | null; as_of: string | null };

/** "Securities in Ban For Trade Date 11-SEP-2026:" then "1,BANDHANBNK" lines. */
export function parseFoBan(csv: string): SurveillanceFlag[] {
  const as_of = isoDate(/Trade Date ([0-9A-Za-z-]+)/.exec(csv)?.[1]);
  return csvRows(csv).flatMap((c) => (c.length >= 2 && /^\d+$/.test(c[0]) && c[1]
    ? [{ symbol: c[1], flag: "fo_ban" as const, stage: null, detail: "In the F&O ban period: no new derivative positions", as_of }]
    : []));
}

export function parseAsm(raw: unknown): SurveillanceFlag[] {
  const d = isRecord(raw) ? raw : {};
  return (["longterm", "shortterm"] as const).flatMap((term) => {
    const block = isRecord(d[term]) ? d[term] as Record<string, unknown> : {};
    return (Array.isArray(block.data) ? block.data : []).filter(isRecord).flatMap((r) => {
      const symbol = str(r.symbol);
      return symbol ? [{ symbol, flag: term === "longterm" ? "asm_long" as const : "asm_short" as const, stage: str(r.asmSurvIndicator), detail: str(r.survDesc), as_of: isoDate(r.asmTime) }] : [];
    });
  });
}

export function parseGsm(raw: unknown): SurveillanceFlag[] {
  return (Array.isArray(raw) ? raw : []).filter(isRecord).flatMap((r) => {
    const symbol = str(r.symbol);
    return symbol ? [{ symbol, flag: "gsm" as const, stage: str(r.gsmStage), detail: str(r.survDesc), as_of: isoDate(r.gsmTime) }] : [];
  });
}

// ---------------------------------------------------------------------------
// Dates to fetch
// ---------------------------------------------------------------------------

/** DDMMYYYY, as NSE archive file names spell a date. */
// ---------------------------------------------------------------------------
// Position limits: combined OI against MWPL, and OI spurts
// ---------------------------------------------------------------------------

export type MwplRow = {
  symbol: string; isin: string | null; name: string | null;
  mwpl: number; open_interest: number; fut_equiv_oi: number;
  limit_next_day: string | null; utilisation_pct: number; as_of: string;
};

/**
 * nsccl/mwpl/combineoi_<DDMMYYYY>.csv: "Date, ISIN, Scrip Name, NSE Symbol, MWPL,
 * Open Interest, Future Equivalent Open Interest, Limit for Next Day". The ban
 * test is future-equivalent OI against MWPL (above 95% in, below 80% out), so
 * that is the utilisation shown - not raw OI, which counts options at full size.
 */
export function parseCombineOi(csv: string): MwplRow[] {
  return records(csv, (c) => c.some((x) => /NSE Symbol/i.test(x))).flatMap((r) => {
    const symbol = str(r["NSE Symbol"]);
    const mwpl = num(r["MWPL"]);
    const oi = num(r["Open Interest"]);
    const feoi = num(r["Future Equivalent Open Interest"]);
    const as_of = isoDate(r["Date"]);
    if (!symbol || !mwpl || oi === null || feoi === null || !as_of) return [];
    return [{
      symbol, isin: str(r["ISIN"]), name: str(r["Scrip Name"]),
      mwpl, open_interest: oi, fut_equiv_oi: feoi,
      limit_next_day: str(r["Limit for Next Day"]),
      utilisation_pct: Math.round((feoi / mwpl) * 10000) / 100,
      as_of,
    }];
  });
}

export type OiSpurt = {
  symbol: string; latest_oi: number; prev_oi: number; change_oi: number;
  change_pct: number | null; volume: number | null; underlying: number | null; trade_date: string;
};

/** /api/live-analysis-oi-spurts-underlyings: { data: [{ symbol, latestOI, prevOI, changeInOI, avgInOI, volume, underlyingValue }], currTradingDate }. */
export function parseOiSpurts(raw: unknown): OiSpurt[] {
  const d = isRecord(raw) ? raw : {};
  const trade_date = isoDate(d.currTradingDate);
  if (!trade_date) return [];
  return jsonRows(d.data).flatMap((r) => {
    const symbol = str(r.symbol);
    const latest = num(r.latestOI);
    const prev = num(r.prevOI);
    if (!symbol || latest === null || prev === null) return [];
    // avgInOI is NSE's percentage change; recomputed when it is missing.
    const pct = num(r.avgInOI) ?? (prev ? Math.round(((latest - prev) / prev) * 10000) / 100 : null);
    return [{
      symbol, latest_oi: latest, prev_oi: prev, change_oi: num(r.changeInOI) ?? latest - prev,
      change_pct: pct, volume: num(r.volume), underlying: num(r.underlyingValue), trade_date,
    }];
  });
}

export const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}${iso.slice(5, 7)}${iso.slice(0, 4)}`;
/** YYYYMMDD, as BSE's file names spell it. */
export const yyyymmdd = (iso: string) => iso.replace(/-/g, "");

/** Weekdays from `from` back to `to`, newest first (holidays are found by a 404, not a calendar). */
export function weekdaysBack(from: string, count: number): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  while (out.length < count) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return out;
}
