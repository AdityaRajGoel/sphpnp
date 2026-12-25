/**
 * Cross-check of the site's daily closes (bhavcopy_eod) against NSE's own MCP server.
 *
 * NSE's terms allow the MCP for information only, not for display, so the site keeps its
 * own sources and uses the MCP to verify them: a figure that disagrees, or a stock missing
 * from a day we have, is corrected from the MCP. If too many disagree at once, that is a
 * definition change or a bad MCP day, not bad data, and nothing is written.
 */

/** Prices a quote must carry to be used at all. */
export const PRICE_FIELDS = ['open', 'high', 'low', 'close', 'prev_close'];
/**
 * Fields compared. Not prev_close: ours is put on the new share basis on the day of a bonus
 * or split, the MCP's is not.
 */
const COMPARED = ['open', 'high', 'low', 'close'];
/** Two prices this close, in rupees, count as equal. */
export const PRICE_TOLERANCE = 0.011;
/** Share of compared stocks that may disagree before the run refuses to write anything. */
export const MAX_FIX_SHARE = 0.05;
/**
 * A quote counting less than this share of our volume is not the day's trading. On 24 Dec 2026
 * the MCP returned Divi's block-deal window (68,025 shares at one price) in place of the day
 * (388,944), and the correct row was overwritten with it.
 */
export const MIN_VOLUME_SHARE = 0.5;
/** Share of our rows the MCP must confirm before the run counts as a check at all. */
export const MIN_COVERAGE = 0.5;

/** The JSON a tools/call returned, from a plain JSON or an SSE ("data: ...") response body. */
export function parseMcpResponse(body) {
  const text = String(body).trim();
  const payloads = text.startsWith('{') ? [text] : text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  for (const p of payloads) {
    let msg;
    try { msg = JSON.parse(p); } catch { continue; }
    if (msg.error) throw new Error(`MCP error: ${msg.error.message ?? JSON.stringify(msg.error)}`);
    const content = msg.result?.content?.find?.((c) => c.type === 'text')?.text;
    if (content !== undefined) {
      try { return JSON.parse(content); } catch { return content; }
    }
    if (msg.result) return msg.result;
  }
  throw new Error('MCP response had no result');
}

const differs = (a, b) => a === null || a === undefined ? true : Math.abs(Number(a) - Number(b)) > PRICE_TOLERANCE;
const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** A quote fit to write: every price a positive number, and the day's range holding open and close. */
export function isSaneQuote(q) {
  if (!PRICE_FIELDS.every((f) => positive(q[f]))) return false;
  return q.low <= Math.min(q.open, q.close) && q.high >= Math.max(q.open, q.close);
}

/**
 * Compare our rows for one trade date with the MCP's quotes.
 * ours: [{ symbol, close, open, high, low, prev_close, ttl_trd_qty }] for `tradeDate`
 * expected: symbols we had on the previous trading day (a stock missing today is filled)
 * theirs: MCP get_bulk_quote quotes [{ symbol, close, open, high, low, prev_close, volume, date }]
 * `partial` lists the quotes left out for covering only part of the day.
 * Every row written carries the same columns; volume comes from the MCP only when it is a
 * real count, else ours is kept.
 */
export function compareQuotes({ tradeDate, ours, expected, theirs }) {
  const mine = new Map(ours.map((r) => [r.symbol, r]));
  const fixes = [];
  const fills = [];
  const partial = [];
  let compared = 0;
  let otherDate = 0;
  let rejected = 0;
  for (const q of theirs) {
    if (q.date !== tradeDate) { otherDate++; continue; }
    if (!isSaneQuote(q)) { rejected++; continue; }
    const row = mine.get(q.symbol);
    const volume = Number.isInteger(q.volume) && q.volume >= 0 ? q.volume : (row?.ttl_trd_qty ?? null);
    const fresh = { symbol: q.symbol, series: 'EQ', trade_date: tradeDate, open: q.open, high: q.high, low: q.low, close: q.close, prev_close: q.prev_close, ttl_trd_qty: volume };
    if (row && Number.isInteger(q.volume) && q.volume < (row.ttl_trd_qty ?? 0) * MIN_VOLUME_SHARE) { partial.push(q.symbol); continue; }
    if (!row) {
      if (expected.has(q.symbol)) fills.push(fresh);
      continue;
    }
    compared++;
    const wrong = COMPARED.filter((f) => differs(row[f], q[f]));
    if (wrong.length) fixes.push({ ...fresh, prev_close: row.prev_close ?? q.prev_close, wrong: wrong.map((f) => `${f} ${row[f]}->${q[f]}`).join(', ') });
  }
  const tooManyFixes = compared > 0 && fixes.length / compared > MAX_FIX_SHARE;
  const tooManyFills = fills.length > Math.max(5, expected.size * MAX_FIX_SHARE);
  return { compared, otherDate, rejected, partial, fixes, fills, apply: !tooManyFixes && !tooManyFills };
}

/** Too little was compared to trust the run: the MCP was down, a day behind, or failing calls. */
export function coverageProblem({ ours, compared, failedCalls }) {
  if (ours === 0) return null;
  if (compared < ours * MIN_COVERAGE) return `compared ${compared} of ${ours} (MCP down, behind, or changed)`;
  if (failedCalls > 0 && compared < ours * 0.9) return `${failedCalls} failed calls, compared ${compared} of ${ours}`;
  return null;
}
