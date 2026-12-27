// Stores the monthly datasets scripts/host-monthly-data.mts fetches from AMFI, NSDL and
// CDSL (AMFI's workbooks need decoding on the host; NSDL refuses the edge runtime), and the
// figures about listed companies that scripts/host-company-indicators.mts fetches.
// The host only fetches; every payload is parsed and validated here
// (_shared/monthly-datasets.ts), so it is treated as untrusted. Protected by SYNC_SECRET.
//
//   POST { amfi?: [{ grid: unknown[][] }], sip_html?: string, fpi_html?: string[], cdsl_html?: string,
//          life_html?: string[], general?: { month: string; grid: unknown[][] }[], cards_html?: string[], fund_assets?: unknown[], vehicle_text?: string[] }
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  type Indicator, mergeIndicators, parseCardStatistics, parseFundAssets, parseGeneralPremium, parseLifePremium,
  parseVehicleSales,
} from "../_shared/company-indicators.ts";
import { parseAmfiMonthlyGrid, parseAmfiSip, parseCdslAccounts, parseFpiMonthly } from "../_shared/monthly-datasets.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UPSERT_CHUNK = 1_000;
const MAX_AMFI_REPORTS = 40;
const isGrid = (v: unknown): v is unknown[][] => Array.isArray(v) && v.length < 2_000 && v.every(Array.isArray);

const isGeneralReport = (v: unknown): v is { month: string; grid: unknown[][] } =>
  typeof (v as { month?: unknown } | null)?.month === "string" && isGrid((v as { grid?: unknown }).grid);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MAX_AMFI_REPORTS) : []);
const texts = (v: unknown): string[] => list(v).filter((x) => typeof x === "string");

/** Adds the posted months to the stored ones. Returns the rows written, or null when the database refused. */
async function storeIndicators(sb: SupabaseClient, body: Record<string, unknown>, now: string): Promise<number | null> {
  const incoming = [
    ...texts(body.life_html).flatMap(parseLifePremium), ...list(body.general).filter(isGeneralReport).flatMap(parseGeneralPremium),
    ...texts(body.cards_html).flatMap(parseCardStatistics), ...list(body.fund_assets).flatMap(parseFundAssets),
    ...texts(body.vehicle_text).flatMap(parseVehicleSales),
  ];
  if (incoming.length === 0) return 0;
  const metrics = [...new Set(incoming.map((r) => r.metric))];
  const { data, error } = await sb.from("company_indicators").select("symbol,metric,points").in("metric", metrics);
  if (error) { console.error("sync-monthly-data company_indicators read failed:", error); return null; }
  const rows = mergeIndicators(data as Indicator[], incoming).map((r) => ({ ...r, latest: r.points[r.points.length - 1][0], fetched_at: now }));
  const { error: refused } = await sb.from("company_indicators").upsert(rows, { onConflict: "symbol,metric" });
  if (refused) { console.error("sync-monthly-data company_indicators upsert failed:", refused); return null; }
  return rows.length;
}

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
  const indicators = await storeIndicators(sb, body, now);
  if (indicators === null) return json({ error: "write failed", table: "company_indicators" }, 500);
  if (indicators > 0) stored.company_indicators = indicators;
  if (Object.keys(stored).length === 0) return json({ error: "no valid rows" }, 400);
  return json({ ok: true, stored });
});
