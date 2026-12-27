// Stores what scripts/host-mcx.mts reads from MCX: futures quotes (market watch, bhavcopy),
// options bhavcopy, spot prices, iCOMDEX indices, the contract calendar and who traded.
// The host only fetches; parsing and validation happen here (_shared/mcx.ts), so the
// posted rows are treated as untrusted input. Protected by SYNC_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseMcxBhavcopy, parseMcxFutures } from "../_shared/mcx.ts";
import { parseMcxCalendar, parseMcxIndices, parseMcxOptions, parseMcxSpot, parseMcxTraders } from "../_shared/mcx-extras.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UPSERT_CHUNK = 1_000;

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "unauthorized" }, 401);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = new Date().toISOString();

  // Each dataset is one key of the post; a post may carry several.
  const jobs: { table: string; key: string; rows: Record<string, unknown>[] }[] = [
    { table: "mcx_futures_daily", key: "trade_date,symbol,expiry", rows: body?.bhavcopy !== undefined ? parseMcxBhavcopy(body.bhavcopy) : parseMcxFutures(body?.rows) },
    { table: "mcx_options_daily", key: "trade_date,symbol,expiry,option_type,strike", rows: parseMcxOptions(body?.options) },
    { table: "mcx_spot_daily", key: "trade_date,symbol,location", rows: parseMcxSpot(body?.spot) },
    { table: "mcx_index_daily", key: "trade_date,code", rows: parseMcxIndices(body?.indices) },
    { table: "mcx_contract_calendar", key: "symbol,expiry", rows: parseMcxCalendar(body?.calendar) },
    { table: "mcx_traders_daily", key: "trade_date,symbol", rows: parseMcxTraders(body?.traders) },
  ];
  const stored: Record<string, number> = {};
  for (const job of jobs) {
    for (let i = 0; i < job.rows.length; i += UPSERT_CHUNK) {
      const chunk = job.rows.slice(i, i + UPSERT_CHUNK).map((r) => ({ ...r, updated_at: now }));
      const { error } = await sb.from(job.table).upsert(chunk, { onConflict: job.key });
      if (error) {
        console.error(`sync-mcx ${job.table} upsert failed:`, error);
        return json({ error: "write failed", table: job.table }, 500);
      }
    }
    if (job.rows.length > 0) stored[job.table] = job.rows.length;
  }
  if (Object.keys(stored).length === 0) return json({ error: "no valid MCX rows" }, 400);
  return json({ ok: true, stored });
});
