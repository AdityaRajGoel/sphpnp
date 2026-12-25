/**
 * Nightly check of the latest day's equity closes against NSE's MCP (bhavcopy server).
 * Logic and safety rules: scripts/lib/nse-mcp-crosscheck.mjs. Runs on the VPS:
 * infra/vps/jobs/nse-mcp-crosscheck.sh. Set DRY_RUN=1 to report without writing.
 */
import { compareQuotes, coverageProblem, parseMcpResponse } from "./lib/nse-mcp-crosscheck.mjs";

const REST_URL = process.env.REST_URL ?? "http://127.0.0.1:8000/rest/v1";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const MCP_URL = process.env.NSE_MCP_URL ?? "https://mcp.nseindia.in/bhavcopy/cm/mcp";
const DRY_RUN = process.env.DRY_RUN === "1";
/** The server's own per-call maximum. */
const BATCH = 50;
/** Pause between MCP calls: about 45 calls a night, spaced like a person asking. */
const SPACING_MS = 700;
/** PostgREST returns at most 1,000 rows per request, whatever the limit asks. */
const PAGE = 1000;

type Row = { symbol: string; close: number | null; open: number | null; high: number | null; low: number | null; prev_close: number | null; ttl_trd_qty: number | null };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

async function rest<T>(query: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${REST_URL}/${query}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`${query.split("?")[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const body = await res.text(); // a write returns 201 with nothing in it
  return (body ? JSON.parse(body) : null) as T;
}

async function allRows<T>(query: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await rest<T[]>(`${query}&limit=${PAGE}&offset=${offset}`);
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

class Mcp {
  private session: string | null = null;
  private id = 0;
  async call(method: string, params: unknown): Promise<unknown> {
    const res = await fetch(MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(this.session ? { "Mcp-Session-Id": this.session } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`MCP ${method}: HTTP ${res.status}`);
    this.session = res.headers.get("mcp-session-id") ?? this.session;
    return parseMcpResponse(await res.text());
  }
  async start(): Promise<void> {
    await this.call("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "site-data-check", version: "1.0" } });
    await fetch(MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(this.session ? { "Mcp-Session-Id": this.session } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
  }
}

async function main(): Promise<void> {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const [latest] = await rest<Array<{ trade_date: string }>>("bhavcopy_eod?select=trade_date&series=eq.EQ&order=trade_date.desc&limit=1");
  if (!latest) throw new Error("bhavcopy_eod has no EQ rows");
  const tradeDate = latest.trade_date;
  const [previous] = await rest<Array<{ trade_date: string }>>(`bhavcopy_eod?select=trade_date&series=eq.EQ&trade_date=lt.${tradeDate}&order=trade_date.desc&limit=1`);
  const ours = await allRows<Row>(`bhavcopy_eod?select=symbol,close,open,high,low,prev_close,ttl_trd_qty&series=eq.EQ&trade_date=eq.${tradeDate}&order=symbol`);
  const yesterday = previous ? await allRows<{ symbol: string }>(`bhavcopy_eod?select=symbol&series=eq.EQ&trade_date=eq.${previous.trade_date}&order=symbol`) : [];
  const expected = new Set(yesterday.map((r) => r.symbol));
  const symbols = [...new Set([...ours.map((r) => r.symbol), ...expected])].sort();

  const mcp = new Mcp();
  await mcp.start();
  const theirs: Array<Record<string, unknown>> = [];
  let failedCalls = 0;
  for (let i = 0; i < symbols.length; i += BATCH) {
    try {
      const result = (await mcp.call("tools/call", { name: "get_bulk_quote", arguments: { symbols: symbols.slice(i, i + BATCH) } })) as { quotes?: Array<Record<string, unknown>> };
      theirs.push(...(result.quotes ?? []));
    } catch (err) {
      failedCalls++;
      console.log(`batch ${i / BATCH + 1} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    await sleep(SPACING_MS);
  }

  const r = compareQuotes({ tradeDate, ours, expected, theirs });
  console.log(`${tradeDate}: compared ${r.compared}, MCP on another date ${r.otherDate}, rejected ${r.rejected}, wrong ${r.fixes.length}, missing ${r.fills.length}, failed calls ${failedCalls}`);
  if (r.partial.length) console.log(`left alone, the MCP had only part of the day: ${r.partial.slice(0, 30).join(" ")}`);
  for (const f of r.fixes.slice(0, 15)) console.log(`wrong ${f.symbol}: ${f.wrong}`);
  if (r.fills.length) console.log(`missing: ${r.fills.slice(0, 30).map((f: { symbol: string }) => f.symbol).join(" ")}`);
  const problem = coverageProblem({ ours: ours.length, compared: r.compared, failedCalls });
  if (problem) throw new Error(`not writing: ${problem}`);
  if (!r.apply) throw new Error("not writing: more than 5% disagree or are missing, which points to a definition change, not bad data");
  if (DRY_RUN) { console.log("dry run: nothing written"); return; }
  const rows = [...r.fixes, ...r.fills].map(({ wrong: _wrong, ...row }: Record<string, unknown>) => ({ ...row, updated_at: new Date().toISOString() }));
  for (let i = 0; i < rows.length; i += 500) {
    await rest("bhavcopy_eod?on_conflict=symbol,series,trade_date", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
  }
  console.log(`written: ${r.fixes.length} corrected, ${r.fills.length} filled`);
}

main().catch((err) => {
  console.log(`failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
