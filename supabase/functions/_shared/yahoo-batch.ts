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

/** Charts for every symbol that answered. Missing ones are the caller's to report. */
export async function fetchCharts(symbols: string[], range: string, interval = "1d"): Promise<Map<string, unknown>> {
  const answers = await Promise.all(chunks([...new Set(symbols)], SYMBOLS_PER_CALL).map((c) => fetchChunk(c, range, interval)));
  return new Map(answers.flatMap((a) => [...a]));
}
