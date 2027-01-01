/**
 * Yahoo's spark endpoint answers up to twenty symbols in one request, each in
 * the same shape as a chart response. A market page costs one or two requests
 * this way instead of one per share.
 */
export const YAHOO_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const SYMBOLS_PER_CALL = 20;
const TIMEOUT_MS = 12_000;

/** Splits a list into runs of at most `size`. */
export function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

/** A spark response as chart responses by symbol; symbols without data are absent. */
export function sparkCharts(json: unknown): Map<string, unknown> {
  const results = (json as { spark?: { result?: unknown } })?.spark?.result;
  if (!Array.isArray(results)) return new Map();
  return new Map(results.flatMap((r: { symbol?: unknown; response?: unknown } | null): [string, unknown][] =>
    typeof r?.symbol === "string" && Array.isArray(r.response) && r.response.length > 0
      ? [[r.symbol, { chart: { result: [r.response[0]] } }]]
      : []));
}

async function fetchChunk(symbols: string[], range: string, interval: string): Promise<Map<string, unknown>> {
  const query = `symbols=${symbols.map(encodeURIComponent).join(",")}&range=${range}&interval=${interval}`;
  for (const host of HOSTS) {
    try {
      const res = await fetch(`https://${host}/v7/finance/spark?${query}`, { headers: { "User-Agent": YAHOO_UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) { await res.body?.cancel(); continue; }
      const charts = sparkCharts(await res.json());
      if (charts.size > 0) return charts;
    } catch (err) {
      console.warn(`yahoo spark ${host}:`, err instanceof Error ? err.message : String(err));
    }
  }
  return new Map();
}

/** Futures whose running series Yahoo loses when one contract gives way to the next, with the months they trade for. */
const CONTRACT_MONTHS: Record<string, { root: string; exchange: string; months: Record<number, string> }> = {
  "CC=F": { root: "CC", exchange: "NYB", months: { 3: "H", 5: "K", 7: "N", 9: "U", 12: "Z" } },
  "CT=F": { root: "CT", exchange: "NYB", months: { 3: "H", 5: "K", 7: "N", 12: "Z" } },
};
/** Fewer daily closes than this in a month or more of asking is a lost series. */
const FEWEST_CLOSES = 15;
const SHORT_RANGES = new Set(["1d", "5d"]);

/** The contract being traded for the next delivery month after this one: "CCH27.NYB" in January 2027. */
export function frontContract(symbol: string, now = new Date()): string | null {
  const future = CONTRACT_MONTHS[symbol];
  if (!future) return null;
  const month = now.getUTCMonth() + 1, year = now.getUTCFullYear();
  const months = Object.keys(future.months).map(Number).sort((a, b) => a - b);
  const next = months.find((m) => m > month);
  return `${future.root}${future.months[next ?? months[0]]}${String(next ? year : year + 1).slice(2)}.${future.exchange}`;
}

const closes = (chart: unknown): number =>
  (chart as { chart?: { result?: { timestamp?: unknown[] }[] } } | undefined)?.chart?.result?.[0]?.timestamp?.length ?? 0;

/** Charts for every symbol that answered. Missing ones are the caller's to report. */
export async function fetchCharts(symbols: string[], range: string, interval = "1d"): Promise<Map<string, unknown>> {
  const answers = await Promise.all(chunks([...new Set(symbols)], SYMBOLS_PER_CALL).map((c) => fetchChunk(c, range, interval)));
  const charts = new Map(answers.flatMap((a) => [...a]));
  const lost = interval !== "1d" || SHORT_RANGES.has(range) ? [] : symbols.flatMap((symbol) => {
    const contract = closes(charts.get(symbol)) < FEWEST_CLOSES ? frontContract(symbol) : null;
    return contract ? [{ symbol, contract }] : [];
  });
  if (lost.length === 0) return charts;
  const contracts = await fetchChunk(lost.map((l) => l.contract), range, interval);
  return new Map([...charts, ...lost.flatMap(({ symbol, contract }): [string, unknown][] => (contracts.has(contract) ? [[symbol, contracts.get(contract)]] : []))]);
}
