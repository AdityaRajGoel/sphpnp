// Stores the monthly datasets scripts/host-monthly-data.mts fetches from AMFI, NSDL and
// CDSL (AMFI's workbooks need decoding on the host; NSDL refuses the edge runtime).
// The host only fetches; every payload is parsed and validated here
// (_shared/monthly-datasets.ts), so it is treated as untrusted. Protected by SYNC_SECRET.
//
//   POST { amfi?: [{ grid: unknown[][] }], sip_html?: string, fpi_html?: string[], cdsl_html?: string }
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseAmfiMonthlyGrid, parseAmfiSip, parseCdslAccounts, parseFpiMonthly } from "../_shared/monthly-datasets.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UPSERT_CHUNK = 1_000;
const MAX_AMFI_REPORTS = 40;
const isGrid = (v: unknown): v is unknown[][] => Array.isArray(v) && v.length < 2_000 && v.every(Array.isArray);

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "unauthorized" }, 401);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "JSON body required" }, 400);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const reports = Array.isArray(body.amfi) ? body.amfi.slice(0, MAX_AMFI_REPORTS) : [];
  const html = (v: unknown) => (typeof v === "string" ? v : "");
  const jobs: { table: string; key: string; rows: Record<string, unknown>[] }[] = [
    { table: "amfi_mf_monthly", key: "month,part,section,category",
      rows: reports.flatMap((r) => (isGrid((r as { grid?: unknown })?.grid) ? parseAmfiMonthlyGrid((r as { grid: unknown[][] }).grid) : [])) },
    { table: "amfi_sip_monthly", key: "month", rows: parseAmfiSip(html(body.sip_html)) },
    { table: "fpi_monthly", key: "month",
      rows: (Array.isArray(body.fpi_html) ? body.fpi_html : []).flatMap((h) => parseFpiMonthly(html(h))) },
    { table: "depository_accounts", key: "depository,as_of", rows: [parseCdslAccounts(html(body.cdsl_html))].filter((r) => r !== null) },
  ];

  const now = new Date().toISOString();
  const stored: Record<string, number> = {};
  for (const job of jobs) {
    for (let i = 0; i < job.rows.length; i += UPSERT_CHUNK) {
      const chunk = job.rows.slice(i, i + UPSERT_CHUNK).map((r) => ({ ...r, fetched_at: now }));
      const { error } = await sb.from(job.table).upsert(chunk, { onConflict: job.key });
      if (error) {
        console.error(`sync-monthly-data ${job.table} upsert failed:`, error);
        return json({ error: "write failed", table: job.table }, 500);
      }
    }
    if (job.rows.length > 0) stored[job.table] = job.rows.length;
  }
  if (Object.keys(stored).length === 0) return json({ error: "no valid rows" }, 400);
  return json({ ok: true, stored });
});
