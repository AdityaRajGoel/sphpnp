// What fetch-screener-data accepts from a visitor, and how often a visitor may
// make it re-quote the universe. Kept apart from the handler so it can be tested.

/** The ranges Yahoo's v8 chart accepts. The search card asks for 1d to 5y. */
const CHART_RANGES = new Set(["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"]);

/** A symbol as the site sends it: RELIANCE, RELIANCE.BO, M&M.NS, BAJAJ-AUTO, 532540.BO. */
const SYMBOL = /^[A-Z0-9&][A-Z0-9&.-]{0,29}$/;

/** Longer than any company name a visitor would type into the search box. */
const MAX_QUERY_LENGTH = 80;

/**
 * A forced refresh re-quotes the whole universe from Yahoo (~35s, ~25 calls).
 * The Refresh button may ask for one at any time, but within this long of the
 * last one the stored rows are already that fresh and are served instead.
 */
export const FORCE_REFRESH_MIN_AGE_MS = 60_000;

export type ScreenerRequest = { refresh: boolean; symbol?: string; query?: string; range?: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The request body, or null when a field could reshape a Yahoo URL (the symbol
 * goes into the chart path, the range into its query string) or is not text.
 */
export function readScreenerRequest(body: unknown): ScreenerRequest | null {
  const b = isRecord(body) ? body : {};
  const out: ScreenerRequest = { refresh: b.refresh === true };

  if (b.symbol !== undefined && b.symbol !== null && b.symbol !== "") {
    if (typeof b.symbol !== "string") return null;
    const symbol = b.symbol.trim().toUpperCase();
    if (!SYMBOL.test(symbol)) return null;
    out.symbol = symbol;
  }
  if (b.range !== undefined && b.range !== null && b.range !== "") {
    if (typeof b.range !== "string" || !CHART_RANGES.has(b.range)) return null;
    out.range = b.range;
  }
  if (b.query !== undefined && b.query !== null) {
    if (typeof b.query !== "string") return null;
    const query = b.query.trim();
    if (query.length > MAX_QUERY_LENGTH) return null;
    if (query) out.query = query;
  }
  return out;
}

/** Whether a refresh asked for now should re-quote Yahoo rather than serve the stored rows. */
export function honourForcedRefresh(requested: boolean, lastUpdate: string | null | undefined, now: number): boolean {
  if (!requested) return false;
  const at = lastUpdate ? Date.parse(lastUpdate) : NaN;
  return !Number.isFinite(at) || now - at >= FORCE_REFRESH_MIN_AGE_MS;
}
