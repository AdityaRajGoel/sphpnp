// Stores what companies' annual reports say about business abroad, large customers and research
// (annual_report_facts). The reports are read on a GitHub machine by scripts/annual-reports.mts, because
// the server has no PDF reader; only the figures arrive here, and each is checked again (cleanReport).
// Protected by SYNC_SECRET.
//
//   POST { action: "due", limit, again }  -> { reports: [{ symbol, fiscal_year, url, sales_cr }] }, largest companies first
//   POST { reports: [...] }        -> { stored, empty, refused }
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanReport, hasFacts, type AnnualReport } from "../_shared/annual-report-clean.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const MAX_REPORTS = 50;
const DEFAULT_DUE = 60;

type Client = ReturnType<typeof createClient>;

async function due(sb: Client, limit: number, again: boolean): Promise<Response> {
  const { data, error } = await sb.rpc("annual_reports_due", { p_limit: limit, p_again: again });
  if (error) { console.error("sync-annual-reports could not list the reports:", error); return json({ error: "could not list the reports" }, 500); }
  return json({ reports: data ?? [] });
}

async function store(sb: Client, input: unknown[]): Promise<Response> {
  const reports = input.slice(0, MAX_REPORTS).map(cleanReport).filter((r): r is AnnualReport => r !== null);
  const now = new Date().toISOString();
  let stored = 0, empty = 0;
  for (const r of reports) {
    const tried = { symbol: r.symbol, tried_url: r.url, tried_at: now };
    // A report that gave nothing leaves last year's facts in place, under last year's name.
    const row = hasFacts(r)
      ? { ...tried, fiscal_year: r.fiscal_year, document_url: r.url, foreign_exchange: r.foreign, regions: r.regions, customers: r.customers, research: r.research, read_at: now }
      : tried;
    const { error } = await sb.from("annual_report_facts").upsert(row, { onConflict: "symbol" });
    if (error) { console.error(`sync-annual-reports write failed for ${r.symbol}:`, error); return json({ error: "could not store the facts", stored }, 500); }
    if (hasFacts(r)) stored += 1; else empty += 1;
  }
  return json({ stored, empty, refused: input.length - reports.length });
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "unauthorized" }, 401);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = (await req.json().catch(() => null)) as { action?: unknown; limit?: unknown; again?: unknown; reports?: unknown } | null;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (body?.action === "due") return due(sb, typeof body.limit === "number" ? Math.round(body.limit) : DEFAULT_DUE, body.again === true);
  if (Array.isArray(body?.reports)) return store(sb, body.reports);
  return json({ error: "send an action or reports" }, 400);
});
