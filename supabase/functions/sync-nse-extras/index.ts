// Two market-wide NSE files the per-stock walk has no place for:
//
//   {"dataset":"margin"}   the margin trading facility file of each of the last
//                          days not yet stored (published a day behind)
//   {"dataset":"issues"}   the newest QIP and preferential issues; "from" and "to"
//                          (DD-MM-YYYY) read an older stretch of preferential ones
//   {}                     both
//
// Protected by SYNC_SECRET; writes use the service-role key.

import { createClient } from "npm:@supabase/supabase-js@2";
import { NSE_DELAY_MS, NSE_HEADERS, fetchNseJsonText, sleep } from "../_shared/nse.ts";
import { marginUrl, parseMarginFunding } from "../_shared/nse-margin-funding.ts";
import { type IssueKind, parseShareIssues, settleIssues, type ShareIssue, type StoredIssue } from "../_shared/nse-share-issues.ts";
import { unzipFirstFile } from "../_shared/unzip.ts";
import { allPages } from "../_shared/paging.ts";
import { SyncObservation } from "../_shared/observation.ts";
import { errorText } from "../_shared/errors.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FUNDING = "nse_margin_funding";
const TOTALS = "nse_margin_funding_totals";
const ISSUES = "nse_share_issues";
const CHUNK = 500;
const KEEP_DAYS = 90;
/** A week back heals missed runs; the most one call may be asked to backfill. */
const DEFAULT_DAYS = 7;
const MAX_DAYS = KEEP_DAYS;
const RUN_BUDGET_MS = 100_000;
const DAY_MS = 86_400_000;

// deno-lint-ignore no-explicit-any
type Db = any;
type Outcome = { written: number; failed: string[] };

const daysAgo = (from: number, n: number) => new Date(from - n * DAY_MS).toISOString().slice(0, 10);

async function upsert(db: Db, table: string, rows: unknown[], onConflict: string, observation: SyncObservation) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + CHUNK), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  observation.recordWrite(table, rows.length);
}

/** One day's file, or 0 when NSE has none for it (a holiday, or not published yet). */
async function syncMarginDay(db: Db, day: string, observation: SyncObservation): Promise<number> {
  const res = await fetch(marginUrl(day), { headers: NSE_HEADERS, signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) { await res.body?.cancel(); return 0; }
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const csv = await unzipFirstFile(bytes).catch(() => {
    throw new Error(`the file is cut or not ready (${bytes.length} bytes, not a complete zip)`);
  });
  const { totals, rows } = parseMarginFunding(csv, day);
  await upsert(db, FUNDING, rows, "symbol,as_of", observation);
  // Written last: a day with totals is a day stored in full.
  await upsert(db, TOTALS, [totals], "as_of", observation);
  return rows.length;
}

async function syncMargin(db: Db, observation: SyncObservation, days: number): Promise<Outcome> {
  const now = Date.now(), started = now;
  const { data, error } = await db.from(TOTALS).select("as_of").gte("as_of", daysAgo(now, days));
  if (error) throw new Error(`${TOTALS}: ${error.message}`);
  const stored = new Set((data ?? []).map((r: { as_of: string }) => r.as_of));
  const todo = Array.from({ length: days }, (_, i) => daysAgo(now, days - i)).filter((d) => !stored.has(d));
  const outcome: Outcome = { written: 0, failed: [] };
  for (const day of todo) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    try {
      outcome.written += await syncMarginDay(db, day, observation);
    } catch (e) {
      outcome.failed.push(`margin funding ${day}: ${errorText(e)}`);
      observation.recordFailure("margin", 1);
    }
    await sleep(NSE_DELAY_MS);
  }
  for (const table of [FUNDING, TOTALS]) {
    const { error: e } = await db.from(table).delete().lt("as_of", daysAgo(now, KEEP_DAYS));
    if (e) throw new Error(`${table}: ${e.message}`);
  }
  return outcome;
}

async function storeIssues(db: Db, issues: ShareIssue[], observation: SyncObservation) {
  const symbols = [...new Set(issues.map((r) => r.symbol))];
  const stored: StoredIssue[] = [];
  for (let i = 0; i < symbols.length; i += 100) {
    stored.push(...await allPages((a, b) => db.from(ISSUES).select("kind,app_id,symbol,allotted_on,listed_on,shares,price")
      .in("symbol", symbols.slice(i, i + 100)).order("kind").order("app_id").range(a, b)) as StoredIssue[]);
  }
  const now = new Date().toISOString();
  const { write, remove } = settleIssues(stored, issues);
  await upsert(db, ISSUES, write.map((r) => ({ ...r, fetched_at: now })), "kind,app_id", observation);
  for (const { kind, app_id } of remove) {
    const { error } = await db.from(ISSUES).delete().eq("kind", kind).eq("app_id", app_id);
    if (error) throw new Error(`${ISSUES}: ${error.message}`);
  }
}

const nseDayParam = (v: unknown) => (typeof v === "string" && /^\d{2}-\d{2}-\d{4}$/.test(v) ? v : null);

async function syncIssues(db: Db, observation: SyncObservation, from: string | null, to: string | null): Promise<Outcome> {
  const range = from && to ? `&from_date=${from}&to_date=${to}` : "";
  const lists: [IssueKind, string][] = [
    ["preferential", `corporate-further-issues-pref?index=FIPREFLS${range}`],
    // The QIP list takes no dates, so a backfill leaves it alone.
    ...(range ? [] : [["qip", "corporate-further-issues-qip?index=FIQIPLS"] as [IssueKind, string]]),
  ];
  const outcome: Outcome = { written: 0, failed: [] };
  for (const [kind, path] of lists) {
    try {
      const issues = parseShareIssues(JSON.parse(await fetchNseJsonText(`https://www.nseindia.in/api/${path}`)), kind);
      await storeIssues(db, issues, observation);
      outcome.written += issues.length;
    } catch (e) {
      outcome.failed.push(`${kind} issues: ${errorText(e)}`);
      observation.recordFailure(kind, 1);
    }
    await sleep(NSE_DELAY_MS);
  }
  return outcome;
}

type Body = { dataset?: string; days?: number; from?: string; to?: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = (await req.json().catch(() => ({}))) as Body;
  const dataset = body.dataset ?? "all";
  if (!["all", "margin", "issues"].includes(dataset)) return json({ ok: false, error: "unknown dataset" }, 400);

  const observation = new SyncObservation(db, `nse-extras-${dataset}`);
  await observation.open({ dataset });
  try {
    const days = Math.min(Math.max(Math.floor(Number(body.days) || DEFAULT_DAYS), 1), MAX_DAYS);
    const margin = dataset === "issues" ? null : await syncMargin(db, observation, days);
    const issues = dataset === "margin" ? null : await syncIssues(db, observation, nseDayParam(body.from), nseDayParam(body.to));
    const failed = [...margin?.failed ?? [], ...issues?.failed ?? []];
    const written = (margin?.written ?? 0) + (issues?.written ?? 0);
    const blocked = written === 0 && failed.length > 0;
    await observation.close({ status: blocked ? "failed" : "ok", detail: { written, failed }, error: blocked ? failed.slice(0, 5).join("; ") : undefined });
    return json({ ok: !blocked, marginRows: margin?.written ?? null, issues: issues?.written ?? null, failed }, blocked ? 502 : 200);
  } catch (e) {
    const message = errorText(e);
    await observation.close({ status: "failed", error: message });
    return json({ ok: false, error: message }, 500);
  }
});
