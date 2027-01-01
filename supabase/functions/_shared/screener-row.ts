// Turns one Yahoo quote object into the row fetch-screener-data upserts into
// screener_stocks.
//
// Pulled out of fetch-screener-data/index.ts (which calls Deno.serve() at
// module scope and therefore cannot be imported into a Node/vitest test
// runner) so this pure, testable logic can be exercised directly - the same
// reason ratios.ts and period.ts live here rather than inline in their
// respective sync functions.

export type StockMeta = { symbol: string; name: string; sector: string };
export type YahooQuoteLike = Record<string, unknown>;

/**
 * A quote whose last trade is more than `maxDays` old: a delisted or suspended
 * stock. Yahoo keeps answering for these with the final price (Tata Metaliks,
 * merged into Tata Steel, still quoted at its 2024 close), so writing it would
 * stamp a dead price as current. A quote without a trade time is not judged.
 */
export function isStaleQuote(q: YahooQuoteLike, nowMs: number, maxDays = 7): boolean {
  const t = q.regularMarketTime;
  const ms = typeof t === "number" && Number.isFinite(t) ? t * 1000 : typeof t === "string" ? Date.parse(t) : NaN;
  return Number.isFinite(ms) && nowMs - ms > maxDays * 86_400_000;
}

// Whether `q` (a Yahoo quote/chart record) carries a usable market cap.
// A missing, zero, negative, or non-numeric value means Yahoo didn't give
// us real data this run - that is NOT the same as the company actually
// having a zero market cap, and must never be treated as one.
export function hasUsableMarketCap(q: YahooQuoteLike): boolean {
  const v = q.marketCap;
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/**
 * Whether `value` is real data Yahoo actually reported, rather than this
 * file's (or fetch-screener-data's own v8 chart fallback's) `?? 0` filler
 * for "we don't know". Mirrors hasUsableMarketCap's rule one level down:
 * missing, non-numeric, or non-finite is never usable, and - because 0 is
 * the established sentinel this codebase already uses for "unknown" on
 * market_cap and (in the v8 fallback) trailingPE - a literal 0 is treated
 * as unusable too, not as "the value is genuinely zero".
 *
 * `allowNegative` exists because some of these fields have real negative
 * values (a stock trading down, a loss-making company's P/E) that must not
 * be discarded just for being negative.
 */
function usableNumber(value: unknown, opts: { allowNegative?: boolean } = {}): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value === 0) return null;
  if (!opts.allowNegative && value < 0) return null;
  return value;
}

// One (row key, source field(s), sign rule) triple per optional column.
// pe is the only field with two candidate source fields (trailingPE falls
// back to forwardPE) - handled as its own case below rather than forced
// into this table.
const OPTIONAL_QUOTE_FIELDS: ReadonlyArray<{
  column: string;
  field: string;
  allowNegative?: boolean;
}> = [
  { column: "price", field: "regularMarketPrice" },
  { column: "change", field: "regularMarketChange", allowNegative: true },
  { column: "change_pct", field: "regularMarketChangePercent", allowNegative: true },
  { column: "high_52", field: "fiftyTwoWeekHigh" },
  { column: "low_52", field: "fiftyTwoWeekLow" },
  { column: "volume", field: "regularMarketVolume" },
  { column: "day_high", field: "regularMarketDayHigh" },
  { column: "day_low", field: "regularMarketDayLow" },
  { column: "open_price", field: "regularMarketOpen" },
  { column: "prev_close", field: "regularMarketPreviousClose" },
];

/** Yahoo's market cap this far from the exchange's price times the shares in issue has missed a bonus or a split. */
const MARKET_CAP_GAP = 0.25;

/**
 * Yahoo's market cap in crore, or `known` (stock_lite_metrics, at the last close) where Yahoo gives
 * none or is far from it. Yahoo never counted LIC's 1:1 bonus of 29 May 2026 and showed half its
 * worth for seven months. The gap is wide because `known` is a day old while the market is open.
 */
function marketCapCrore(q: YahooQuoteLike, known: number | null): number | null {
  const yahoo = hasUsableMarketCap(q) ? Math.round((q.marketCap as number) / 10000000) : null;
  if (known === null || !(known > 0)) return yahoo;
  return yahoo === null || Math.abs(yahoo / known - 1) > MARKET_CAP_GAP ? Math.round(known) : yahoo;
}

/**
 * `consolidatedPe` is the P/E on the company's consolidated earnings (stock_lite_metrics), the one
 * every other page shows. Yahoo's stays on old earnings per share after a split or bonus - Bosch
 * read 3.1 against 62 (Dec 2026) - so it is used only where the other is missing.
 */
export function buildStockRow(stock: StockMeta, q: YahooQuoteLike, consolidatedPe: number | null = null, knownMarketCap: number | null = null): Record<string, unknown> {
  const row: Record<string, unknown> = {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    updated_at: new Date().toISOString(),
  };

  for (const { column, field, allowNegative } of OPTIONAL_QUOTE_FIELDS) {
    const value = usableNumber(q[field], { allowNegative });
    if (value !== null) row[column] = value;
  }

  // trailingPE falls back to forwardPE - the only field with two candidate
  // sources - so it cannot live in the table above.
  const pe = usableNumber(consolidatedPe)
    ?? usableNumber(q.trailingPE, { allowNegative: true })
    ?? usableNumber(q.forwardPE, { allowNegative: true });
  if (pe !== null) row.pe = pe;

  // market_cap keeps its own pre-existing rule (hasUsableMarketCap) and unit
  // conversion (raw Yahoo value -> crores) rather than being folded into
  // OPTIONAL_QUOTE_FIELDS, which assumes a 1:1 field-to-column passthrough.
  const marketCap = marketCapCrore(q, knownMarketCap);
  if (marketCap !== null) row.market_cap = marketCap;

  return row;
}

/**
 * Groups rows by the exact set of keys they carry, so each group can be
 * upserted in its own PostgREST call.
 *
 * PostgREST's bulk upsert derives one fixed column list per call from the
 * batch it is given. Rows that omit different optional columns - because
 * Yahoo returned different fields for different symbols this run - must
 * never share a call: mixing shapes either errors or fills the "missing"
 * row's omitted columns with NULL, overwriting whatever good value is
 * already stored there. See hasUsableMarketCap's original two-bucket split
 * in fetch-screener-data, which this generalizes to every optional field
 * buildStockRow may omit.
 */
export function groupRowsByShape(
  rows: Record<string, unknown>[],
): Record<string, unknown>[][] {
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const key = Object.keys(row).sort().join(",");
    const group = groups.get(key);
    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }
  return [...groups.values()];
}

export type ExchangeBar = {
  symbol: string;
  trade_date: string;
  prev_close: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
};

/**
 * A screener quote from NSE's own daily close (eq_eod), for a listed stock Yahoo
 * gave nothing usable for. Without it the row froze: ITC Hotels sat at its
 * 3 August price for six weeks. Only the day's fields are set, and the market cap
 * where screener.in's last visit gives one: moved to this close, and left alone when the price
 * has moved further than trading explains (a bonus or split since). P/E and the 52-week range
 * keep their stored values. Null without a usable close.
 */
export function exchangeCloseRow(bar: ExchangeBar, visit: { market_cap: number | null; price: number | null } | null = null): Record<string, unknown> | null {
  const close = typeof bar.close === "number" && Number.isFinite(bar.close) && bar.close > 0 ? bar.close : null;
  if (close === null) return null;
  const prev = typeof bar.prev_close === "number" && bar.prev_close > 0 ? bar.prev_close : null;
  return {
    symbol: bar.symbol,
    price: close,
    open_price: bar.open,
    day_high: bar.high,
    day_low: bar.low,
    volume: bar.volume,
    ...(visit?.market_cap && visit.price && close / visit.price > 0.7 && close / visit.price < 1.5 ? { market_cap: Math.round(visit.market_cap * close / visit.price) } : {}),
    ...(prev === null ? {} : { prev_close: prev, change: close - prev, change_pct: ((close - prev) / prev) * 100 }),
    updated_at: new Date().toISOString(),
  };
}
