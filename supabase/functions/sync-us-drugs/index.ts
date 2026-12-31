// US drug approvals and recalls of Indian listed companies (us_drug_records), five years of them, from openFDA.
// Two requests a company, about 70 in all; the service allows 240 a minute without a key.
// Protected by SYNC_SECRET; writes use the service-role key.
//
//   {}                      every company in _shared/us-drugs.ts
//   {"symbols":["LUPIN"]}   only these

import { createClient } from "npm:@supabase/supabase-js@2";
import { approvalsUrl, parseApprovals, parseRecalls, recallsUrl, US_DRUG_NAMES, type UsDrugRecord } from "../_shared/us-drugs.ts";
import { SyncObservation } from "../_shared/observation.ts";
import { errorText } from "../_shared/errors.ts";

const YEARS = 5;
const CHUNK = 500;
const DELAY_MS = 350;
const TIMEOUT_MS = 30_000;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// deno-lint-ignore no-explicit-any
type Db = any;

/** Every match, none when the service has none (it answers 404), an error when there are more than one answer holds. */
async function readAll(url: string): Promise<unknown[]> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await res.json().catch(() => null) as { error?: { code?: string }; meta?: { results?: { total?: number } }; results?: unknown[] } | null;
  if (res.status === 404 && body?.error?.code === "NOT_FOUND") return [];
  if (!res.ok || !Array.isArray(body?.results)) throw new Error(`openFDA HTTP ${res.status}`);
  const total = body.meta?.results?.total ?? 0;
  if (total > body.results.length) throw new Error(`openFDA has ${total} matches and gave ${body.results.length}`);
  return body.results;
}

/**
 * One company's approvals, or its recalls, in place of those held: an application that was sold leaves its list.
 * An empty answer takes away only what is past the five years, as the service also says "no matches" while it
 * rebuilds an index.
 */
async function store(db: Db, symbol: string, kind: UsDrugRecord["kind"], rows: UsDrugRecord[], from: string, now: string): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await db.from("us_drug_records").upsert(rows.slice(i, i + CHUNK).map((r) => ({ ...r, fetched_at: now })), { onConflict: "kind,ref" });
    if (error) throw new Error(`us_drug_records: ${error.message}`);
  }
  const held = db.from("us_drug_records").delete().eq("symbol", symbol).eq("kind", kind);
  const { error } = await (rows.length > 0 ? held.lt("fetched_at", now) : held.lt("day", from));
  if (error) throw new Error(`us_drug_records: ${error.message}`);
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = (await req.json().catch(() => ({}))) as { symbols?: unknown };
  const asked = Array.isArray(body.symbols) ? body.symbols : null;
  const symbols = Object.keys(US_DRUG_NAMES).filter((s) => !asked || asked.includes(s));
  if (symbols.length === 0) return json({ ok: false, error: "no such company on the list" }, 400);

  const observation = new SyncObservation(db, "us-drugs");
  await observation.open({ companies: symbols.length });
  const today = new Date();
  const to = today.toISOString().slice(0, 10), now = today.toISOString();
  const from = new Date(Date.UTC(today.getUTCFullYear() - YEARS, today.getUTCMonth(), today.getUTCDate())).toISOString().slice(0, 10);
  const failed: string[] = [];
  let written = 0;
  try {
    for (const symbol of symbols) {
      try {
        const approvals = parseApprovals(await readAll(approvalsUrl(symbol, from, to)), symbol, from);
        await sleep(DELAY_MS);
        const recalls = parseRecalls(await readAll(recallsUrl(symbol, from, to)), symbol, from);
        await store(db, symbol, "approval", approvals, from, now);
        await store(db, symbol, "recall", recalls, from, now);
        written += approvals.length + recalls.length;
      } catch (e) {
        failed.push(`${symbol}: ${errorText(e)}`);
        observation.recordFailure(symbol, 1);
      }
      await sleep(DELAY_MS);
    }
    observation.recordWrite("us_drug_records", written);
    // One company left out is a failure: sync.sh then runs it all again, which takes about half a minute.
    const ok = failed.length === 0 && written > 0;
    await observation.close({ status: ok ? "ok" : "failed", detail: { written, failed }, error: ok ? undefined : failed.slice(0, 5).join("; ") || "no records" });
    return json({ ok, companies: symbols.length, written, failed }, ok ? 200 : 502);
  } catch (e) {
    const message = errorText(e);
    await observation.close({ status: "failed", error: message });
    return json({ ok: false, error: message }, 500);
  }
});
