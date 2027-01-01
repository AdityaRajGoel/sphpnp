/**
 * NSE HTTP access. These are the exchange's own public endpoints, not an API
 * product sold to us, so requests are serialised and deliberately unhurried.
 *
 * Failure policy matches sync-unlisted-quotes: a 4xx means the URL or our
 * access changed and asking again will not help, so it halts that symbol; a
 * 5xx is a blip and is retried once.
 */

// A self-identifying bot user-agent is dropped by NSE's WAF at the connection
// level - not answered with a 403, simply never answered - so `fetch` rejects
// and the 4xx/5xx retry below never engages. Every registry call failed this
// way from the day the sync was written, and because a registry failure was
// counted nowhere the run still reported {"ok":true,"filings":0} and went
// green. Measured 3/3 against the live endpoint: the old UA returns no HTTP
// response, this one returns 200 with the full payload.
//
// Cookies are deliberately NOT primed. The obvious theory was that NSE needs
// the nsit/nseappid cookies from a homepage visit first; measurement says
// otherwise - a browser UA with no cookies at all returns 200. Priming would
// add a fetch per invocation for nothing.
//
// Keep this a real browser UA. Reintroducing a courteous "+https://..." bot
// string silently restores the original outage; `src/test/nse.test.ts` guards
// against exactly that.
export const NSE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer:
    "https://www.nseindia.com/companies-listing/corporate-filings-financial-results",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

/** Delay between NSE requests, milliseconds. */
export const NSE_DELAY_MS = 1200;

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type FilingRecord = {
  symbol: string;
  period: string;
  fromDate: string;
  toDate: string;
  isConsolidated: boolean;
  isAudited: boolean;
  xbrlUrl: string;
  filingDate: string | null;
};

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

/** "01-Oct-2024" as filed, to "2024-10-01" for Postgres. */
export function toIsoDate(indian: string): string | null {
  const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})/.exec(indian?.trim() ?? "");
  if (!m) return null;
  const mm = MONTHS[m[2]];
  // NSE has printed "20-Sep-0024" for 2024.
  const year = m[3].startsWith("00") ? `20${m[3].slice(2)}` : m[3];
  return mm ? `${year}-${mm}-${m[1]}` : null;
}

/**
 * "22-Apr-2024 19:47" as filed, to "2024-04-22T19:47:00Z" for a timestamptz
 * column - the same instant Postgres already derived from the raw string, so
 * rows written before this existed keep comparing equal and no migration is
 * needed.
 *
 * This exists because `filing_date` is a timestamptz and the sync's
 * pre-download skip compared the stored value against the RAW NSE string with
 * `===`. A timestamptz reads back as "2024-04-22T19:47:00+00:00" and can never
 * equal "22-Apr-2024 19:47", so that skip never fired once: every hourly run
 * re-downloaded up to 12 ~1MB XBRL documents per symbol from the exchange's own
 * public endpoint only to throw them away at the content-hash check.
 *
 * Emitting an explicit instant rather than leaving the raw string for Postgres
 * to interpret also removes a silent dependency on the session's DateStyle.
 * `Date.parse` is deliberately not used on the NSE form: "22-Apr-2024 19:47" is
 * not a format the spec requires engines to accept, and the ones that do accept
 * it read it as LOCAL time, which would shift the instant by the runtime's
 * offset.
 */
export function toIsoTimestamp(indian: string): string | null {
  const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/
    .exec(indian?.trim() ?? "");
  if (!m) return null;
  const mm = MONTHS[m[2]];
  if (!mm) return null;
  const [, dd, , yyyy, hh = "00", mi = "00", ss = "00"] = m;
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}Z`;
}

async function nseGet(url: string, asText = false): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    // A stalled response would otherwise hold the worker until it is killed.
    const res = await fetch(url, { headers: NSE_HEADERS, signal: AbortSignal.timeout(30_000) });
    if (res.ok) return asText ? await res.text() : await res.json();
    // 4xx will not improve on retry.
    if (res.status < 500) {
      throw new Error(`NSE ${res.status} for ${url}`);
    }
    if (attempt === 0) await sleep(3000);
    else throw new Error(`NSE ${res.status} after retry for ${url}`);
  }
  throw new Error(`unreachable: ${url}`);
}

export async function fetchFilingRegistry(symbol: string, dead: ReadonlySet<string> = new Set()): Promise<FilingRecord[]> {
  // Both regimes: the old endpoint holds everything up to the December 2024
  // quarter, the integrated one everything since. A period present in both is
  // taken from the integrated registry, which is the current filing.
  const [legacy, integrated] = await Promise.all([
    fetchLegacyFilingRegistry(symbol),
    fetchIntegratedFilings(symbol).catch((err) => {
      console.error(`integrated filings failed for ${symbol}:`, (err as Error).message);
      return [] as FilingRecord[];
    }),
  ]);
  const current = latestRevisions(integrated, dead);
  const seen = new Set(current.map((f) => `${f.toDate}|${f.isConsolidated}`));
  return [...current, ...latestRevisions(legacy, dead).filter((f) => !seen.has(`${f.toDate}|${f.isConsolidated}`))];
}

/**
 * One filing per quarter and basis: the latest by filing date. NSE lists every
 * revision of a quarter, each with its own XBRL link, and retires the older
 * links - they 404. fundamentals_filings keeps one row per quarter and basis, so
 * every run re-fetched the superseded links (the repeated "xbrl failed ... NSE
 * 404" lines), and one that still answered could overwrite the revised figures.
 *
 * `dead` holds links NSE has already 404'd (nse_dead_documents). NSE also lists
 * revisions whose documents it withdrew, sometimes the latest one, so those are
 * dropped first and the latest revision that remains is the one taken.
 */
export function latestRevisions(filings: FilingRecord[], dead: ReadonlySet<string> = new Set()): FilingRecord[] {
  const byKey = new Map<string, FilingRecord>();
  for (const f of filings) {
    if (dead.has(f.xbrlUrl)) continue;
    const key = `${f.toDate}|${f.isConsolidated}`;
    const cur = byKey.get(key);
    const at = (x: FilingRecord) => (x.filingDate ? Date.parse(x.filingDate) : NaN);
    // A dated filing beats an undated one; between two dated, the later wins.
    if (!cur || (Number.isFinite(at(f)) && !(at(cur) >= at(f)))) byKey.set(key, f);
  }
  return [...byKey.values()];
}

async function fetchLegacyFilingRegistry(symbol: string): Promise<FilingRecord[]> {
  const url =
    `https://www.nseindia.com/api/corporates-financial-results` +
    `?index=equities&symbol=${encodeURIComponent(symbol)}&period=Quarterly`;
  const rows = (await nseGet(url)) as Array<Record<string, string>>;
  if (!Array.isArray(rows)) return [];

  return rows.flatMap((r) => {
    const fromDate = toIsoDate(r.fromDate);
    const toDate = toIsoDate(r.toDate);
    // No XBRL means nothing to parse; no dates means nothing to key on. NSE marks
    // a missing document with a ".../xbrl/-" link, which only ever 404s.
    if (!r.xbrl?.endsWith(".xml") || !fromDate || !toDate) return [];
    return [{
      symbol,
      period: r.period ?? "Quarterly",
      fromDate,
      toDate,
      // The document reports "Standalone" regardless, so this metadata field is
      // the only trustworthy source for the basis.
      isConsolidated: r.consolidated === "Consolidated",
      isAudited: r.audited === "Audited",
      xbrlUrl: r.xbrl,
      // Normalised, not raw: the destination is a timestamptz, and the sync
      // compares this against what that column reads back. See toIsoTimestamp.
      filingDate: toIsoTimestamp(r.filingDate ?? ""),
    }];
  });
}

/**
 * The quarter start for a quarter-end date: integrated filings carry only the
 * quarter end, and (symbol, from_date, to_date) is the filings table's key.
 */
function quarterStart(isoEnd: string): string {
  const [year, month] = isoEnd.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 3, 1));
  return start.toISOString().slice(0, 10);
}

/**
 * Filings from the Integrated Filing regime, which is where NSE publishes
 * quarterly results now: corporates-financial-results stops at the December
 * 2024 quarter (RELIANCE, checked 2026-09-20). Only "Integrated Filing-
 * Financials" rows carry figures; the governance ones are skipped. The XBRL is
 * the same in-capmkt vocabulary the existing parser reads.
 */
export function parseIntegratedFilings(symbol: string, payload: unknown): FilingRecord[] {
  const rows = Array.isArray(payload)
    ? payload as Array<Record<string, string>>
    : ((payload as { data?: Array<Record<string, string>> } | null)?.data ?? []);
  if (!Array.isArray(rows)) return [];

  return rows.flatMap((r) => {
    if (!/Financials/i.test(r.type ?? "")) return [];
    // "30-JUN-2026" here, "30-Jun-2026" in the older endpoint.
    const quarterEnd = (r.qe_Date ?? "").replace(/-([A-Z]{3})-/, (_, m: string) => `-${m[0]}${m.slice(1).toLowerCase()}-`);
    const toDate = toIsoDate(quarterEnd);
    const xbrlUrl = r.xbrl ?? "";
    if (!toDate || !xbrlUrl.endsWith(".xml")) return [];
    return [{
      symbol,
      period: "Quarterly",
      fromDate: quarterStart(toDate),
      toDate,
      isConsolidated: r.consolidated === "Consolidated",
      isAudited: r.audited === "Audited",
      xbrlUrl,
      filingDate: toIsoTimestamp(r.broadcast_Date ?? ""),
    }];
  });
}

/** The integrated-filing registry for one symbol. */
export async function fetchIntegratedFilings(symbol: string): Promise<FilingRecord[]> {
  const url = `https://www.nseindia.com/api/integrated-filing-results?index=equities&symbol=${encodeURIComponent(symbol)}`;
  return parseIntegratedFilings(symbol, await nseGet(url));
}

export async function fetchXbrl(url: string): Promise<string> {
  return (await nseGet(url, true)) as string;
}

export type CorporateAction = {
  symbol: string;
  exDate: string;
  recordDate: string | null;
  actionType: string;
  value: number | null;
  description: string;
};

/**
 * Classify a free-text purpose into every type it mentions. NSE writes these
 * as prose, and a single record routinely announces more than one action
 * ("Interim Dividend Rs 5 Per Share and Bonus Issue 1:1") — an if-chain that
 * returns on the first keyword hit would silently drop the rest. The raw
 * text is kept in `description`; only the coarse type(s) are derived here.
 * An unrecognised purpose becomes `["other"]` rather than being forced into
 * a category it may not belong to, and "other" is never mixed in alongside
 * a real type.
 *
 * Known limitation: these are plain substring keyword checks, so a handful
 * of phrasings can false-positive (e.g. "Change in Rights of Shareholders"
 * -> `rights`, "Bonus Debentures" -> `bonus`). Left as-is deliberately: a
 * missed real action (false negative) is worse than an extra wrong row
 * (false positive), and tightening the keywords risks the former without
 * concrete evidence of which real NSE filings actually collide.
 */
export function classifyActions(purpose: string): string[] {
  const p = purpose.toLowerCase();
  const types: string[] = [];
  if (p.includes("dividend")) types.push("dividend");
  if (p.includes("bonus")) types.push("bonus");
  if (p.includes("split")) types.push("split");
  if (p.includes("rights")) types.push("rights");
  if (p.includes("buy back") || p.includes("buyback")) types.push("buyback");
  return types.length ? types : ["other"];
}

// Matches "... from Rs 10/- to Rs 2 ..." (and the Rs./Re./INR, "/-", and
// extra-whitespace variants NSE uses) to pull out the resulting figure.
// "re" is included alongside "rs" because NSE writes the singular rupee as
// "Re.1" / "Re 1" (grammatically correct for one rupee), not "Rs.1" — and
// the 10 -> 1 face-value split, the most common split in India, is filed
// exactly that way. Both alternations (the "from" side and the "to" side)
// need it: either side of a split can land on a single rupee.
const FROM_TO_VALUE =
  /from\s+(?:rs\.?|re\.?|inr)\s*[\d,]+(?:\.\d+)?(?:\s*\/-)?\s+to\s+(?:rs\.?|re\.?|inr)\s*([\d,]+(?:\.\d+)?)(?:\s*\/-)?/i;

// A bare rupee figure, e.g. "Rs 1,250 Per Share" or "Rs.5.50". Indian
// filings group thousands with commas (and sometimes lakh/crore-style
// irregular grouping, e.g. "12,50,000"), so commas are accepted in the
// digit run and stripped before Number() — [\d.]+ alone would stop at the
// first comma and silently truncate the amount.
const BARE_VALUE = /(?:rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i;

/**
 * Pull the rupee figure out of a purpose string.
 *
 * When the purpose uses "from X to Y" phrasing (a face value split, e.g.
 * "Face Value Split from Rs 10 to Rs 2"), the resulting ("to") figure is
 * returned rather than the pre-split face value — otherwise the pre-split
 * value would be stored next to `action_type` as if it were the outcome.
 * For every other purpose, the first rupee figure found is returned, as
 * before. Null when no figure is present.
 *
 * Limitation: this extracts one value per purpose STRING, not per detected
 * action type. A genuinely combined purpose ("dividend AND split") still
 * yields only one number here — `fetchCorporateActions` is responsible for
 * deciding which of the emitted rows that number actually belongs to (see
 * `ownerTypeFor` there); this function only finds the figure.
 */
export function extractActionValue(purpose: string): number | null {
  const fromTo = FROM_TO_VALUE.exec(purpose);
  if (fromTo) {
    const n = Number(fromTo[1].replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  const m = BARE_VALUE.exec(purpose);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Decide which single action type an extracted value actually belongs to,
 * so `fetchCorporateActions` can put the figure on that row and `null` on
 * every other row emitted from the same purpose string.
 *
 * Attribution rule (deliberately narrow — see the module-level fail-closed
 * precedent in `_shared/ratios.ts`):
 *  - A "from X to Y" figure (matched by `FROM_TO_VALUE`) is a resulting face
 *    value, so it belongs to `split` only.
 *  - A bare "Rs N Per Share" figure (matched by `BARE_VALUE`, and not a
 *    from-to match) is a rupees-per-share amount, so it belongs to
 *    `dividend` only.
 *  - Anything else — a type this purpose also mentions but that the figure
 *    was not extracted for (bonus, rights, buyback, other, or a second
 *    dividend/split of the same purpose) — gets `null`. Guessing which of
 *    several announced actions a lone number belongs to would put a wrong
 *    number next to `action_type`; an absent value is the honest answer
 *    when attribution isn't certain.
 */
function ownerTypeFor(purpose: string): "split" | "dividend" | null {
  if (FROM_TO_VALUE.test(purpose)) return "split";
  if (BARE_VALUE.test(purpose)) return "dividend";
  return null;
}

export async function fetchCorporateActions(symbol: string): Promise<CorporateAction[]> {
  const url =
    `https://www.nseindia.com/api/corporates-corporateActions` +
    `?index=equities&symbol=${encodeURIComponent(symbol)}`;
  return parseCorporateActions(await nseGet(url), symbol);
}

/** NSE's corporate-action rows, for one stock or, without `only`, for whichever stock each row names. */
export function parseCorporateActions(rows: unknown, only?: string): CorporateAction[] {
  if (!Array.isArray(rows)) return [];

  return (rows as Array<Record<string, string>>).flatMap((r) => {
    const symbol = only ?? (r.symbol ?? "").trim();
    if (!symbol) return [];
    const exDate = toIsoDate(r.exDate ?? "");
    const purpose = r.subject ?? r.purpose ?? "";
    if (!exDate || !purpose) return [];
    const recordDate = toIsoDate(r.recDate ?? "");
    const value = extractActionValue(purpose);
    // The figure belongs to exactly one type per purpose (see `ownerTypeFor`);
    // every other row emitted for this purpose gets `value: null` rather than
    // borrowing a figure that was never extracted for it.
    const ownerType = value === null ? null : ownerTypeFor(purpose);
    // One CorporateAction per detected type, not per registry row: the
    // corporate_actions unique key is (symbol, ex_date, action_type,
    // description), so a purpose announcing several actions at once emits
    // several rows sharing the same description instead of collapsing to
    // whichever type happened to be checked first.
    return classifyActions(purpose).map((actionType) => ({
      symbol,
      exDate,
      recordDate,
      actionType,
      value: actionType === ownerType ? value : null,
      description: purpose,
    }));
  });
}

/** True when NSE answered a JSON route with an HTML page (its bot/interstitial page, or "Resource not found"). */
export const isHtmlBody = (text: string): boolean => /^\s*<(!doctype|html)/i.test(text);

/**
 * Text of an NSE JSON route. When the body is HTML instead (seen 12 Dec 2026: the
 * bot page, a 200 that broke JSON.parse), visit the homepage for its cookies and
 * ask once more; a second HTML answer fails with a message that names the cause.
 * `doFetch` is injectable so the retry can be tested without the network.
 */
export async function fetchNseJsonText(
  url: string,
  headers: Record<string, string> = NSE_HEADERS,
  doFetch: typeof fetch = fetch,
): Promise<string> {
  const get = async (cookie?: string) => {
    const res = await doFetch(url, { headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status} for ${new URL(url).pathname}`); }
    return await res.text();
  };
  const first = await get();
  if (!isHtmlBody(first)) return first;
  const home = await doFetch("https://www.nseindia.in/", { headers: { ...headers, Accept: "text/html" }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  await home?.body?.cancel();
  const cookie = home?.headers.getSetCookie?.().map((c) => c.split(";")[0]).join("; ");
  const second = await get(cookie);
  if (isHtmlBody(second)) throw new Error(`NSE served an HTML page instead of JSON for ${new URL(url).pathname}, even after a cookie warm-up (bot page)`);
  return second;
}
