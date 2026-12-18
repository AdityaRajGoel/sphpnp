/**
 * Stock figures an AI report may be cached with.
 *
 * Reports are cached per symbol for the IST day and served to every visitor, but the request
 * carries the stock's figures from the browser. A forged request (price 1, P/E 999) used to be
 * written into the shared report for the day (security review, Dec 2026). A report is now built
 * from the server's own quote: screener_stocks (intraday) first, stock_lite_metrics (end of day,
 * every listed stock) second. Without either, the visitor still gets an answer, uncached.
 */

const SYMBOL = /^[A-Z0-9&._-]{1,20}$/;

export function normaliseSymbol(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toUpperCase();
  return SYMBOL.test(s) ? s : null;
}

/** The quote fields a report reads (enrichStockData and the prompt). */
const QUOTE_FIELDS = ["name", "sector", "price", "change", "change_pct", "market_cap", "pe", "high_52", "low_52", "volume", "day_high", "day_low", "open_price", "prev_close"] as const;

type Row = Record<string, unknown>;
const known = (v: unknown) => v !== null && v !== undefined && v !== "";

export function withServerQuote<T extends Row>(client: T, screener: Row | null, lite: Row | null): { data: T; trusted: boolean } {
  if (!screener && !lite) return { data: client, trusted: false };
  const server: Row = screener
    ? Object.fromEntries(QUOTE_FIELDS.filter((f) => known(screener[f])).map((f) => [f, screener[f]]))
    : Object.fromEntries(Object.entries({
        price: lite!.close, prev_close: lite!.prev_close, change_pct: lite!.change_pct, volume: lite!.volume,
        high_52: lite!.high_52, low_52: lite!.low_52, market_cap: lite!.market_cap_cr, pe: lite!.pe,
      }).filter(([, v]) => known(v)));
  // Every client quote field goes; only the server's are put back.
  const rest = Object.fromEntries(Object.entries(client).filter(([k]) => !(QUOTE_FIELDS as readonly string[]).includes(k)));
  return { data: { ...rest, ...server } as T, trusted: true };
}
