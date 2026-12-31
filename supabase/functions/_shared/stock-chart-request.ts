// What fetch-stock-chart accepts from a visitor and the Yahoo symbol it becomes.
// Kept apart from the handler so it can be tested.

/** "5yw" is five years by the week, for the P/E history; Yahoo itself only knows "5y". */
const RANGES = ["1d", "5d", "1mo", "3mo", "6mo", "1y", "5y", "5yw"] as const;
export type ChartRange = typeof RANGES[number];
const DEFAULT_RANGE: ChartRange = "3mo";

/** RELIANCE, M&M, BAJAJ-AUTO, 532540.BO, "NIFTY 50", ^NSEI. Nothing that could reshape the Yahoo URL. */
const SYMBOL = /^\^?[A-Z0-9&][A-Z0-9&._ -]{0,29}$/;

/** The symbol and range asked for, or null when the symbol is missing or not a symbol. */
export function readChartRequest(body: { symbol?: unknown; range?: unknown }): { symbol: string; range: ChartRange } | null {
  if (typeof body.symbol !== "string") return null;
  const symbol = body.symbol.trim().toUpperCase();
  if (!SYMBOL.test(symbol)) return null;
  return { symbol, range: RANGES.find((r) => r === body.range) ?? DEFAULT_RANGE };
}

/** Map an NSE symbol to Yahoo Finance's. */
export function toYahoo(symbol: string): string {
  if (symbol === "NIFTY" || symbol === "NIFTY 50") return "^NSEI";
  if (symbol === "BANKNIFTY" || symbol === "BANK NIFTY") return "^NSEBANK";
  if (symbol === "SENSEX") return "^BSESN";
  if (symbol === "NIFTYIT" || symbol === "NIFTY IT") return "^CNXIT";
  if (symbol === "FINNIFTY" || symbol === "NIFTY FIN" || symbol === "NIFTYFIN") return "NIFTY_FIN_SERVICE.NS";

  // Handle special characters
  const cleaned = symbol.replaceAll("&", "%26");

  // Idempotent: callers may pass a bare NSE code ("WIPRO") or a symbol that is
  // already Yahoo-shaped. fetch-stock-prices now forwards the latter, and
  // appending unconditionally produced "HDFCLIFE.NS.NS", which Yahoo answers
  // with a 404.
  if (/^\^/.test(cleaned) || /\.(NS|BO)$/i.test(cleaned)) return cleaned;

  return `${cleaned}.NS`;
}

/** The same chart API on two hosts; one can answer 5xx for minutes while the other works. */
const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"] as const;
const YAHOO_HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" };
const YAHOO_TIMEOUT_MS = 10_000;

/**
 * Yahoo's chart for one symbol, asking the second host when the first answers 5xx or not at all
 * (ten charts failed that way on 24 Dec 2026). A 4xx is an answer about the symbol: returned as is.
 */
export async function fetchYahooChart(yahooSymbol: string, range: ChartRange, interval: string, doFetch: typeof fetch = fetch): Promise<Response> {
  const ask = (host: string) => doFetch(
    `https://${host}/v8/finance/chart/${yahooSymbol}?range=${range === "5yw" ? "5y" : range}&interval=${interval}&includePrePost=false`,
    { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(YAHOO_TIMEOUT_MS) },
  );
  const first = await ask(YAHOO_HOSTS[0]).catch(() => null);
  if (first && first.status < 500) return first;
  await first?.body?.cancel();
  return await ask(YAHOO_HOSTS[1]);
}
