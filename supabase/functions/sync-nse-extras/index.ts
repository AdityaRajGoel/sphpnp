// Market-wide NSE files the per-stock walk has no place for:
//
//   {"dataset":"margin"}   the margin trading facility file of each of the last
//                          days not yet stored (published a day behind)
//   {"dataset":"issues"}   the newest QIP and preferential issues; "from" and "to"
//                          (DD-MM-YYYY) read an older stretch of preferential ones
//   {"dataset":"lending"}  shares lent and borrowed on each of the last days not yet stored
//   {"dataset":"rates"}    the least a buyer must put up for each share, newest day only
//   {}                     all four
//
// Protected by SYNC_SECRET; writes use the service-role key.

import { createClient } from "npm:@supabase/supabase-js@2";
import { NSE_DELAY_MS, NSE_HEADERS, fetchNseJsonText, sleep } from "../_shared/nse.ts";
import { marginUrl, parseMarginFunding } from "../_shared/nse-margin-funding.ts";
import { marginRatesUrl, parseMarginRates } from "../_shared/nse-margin-rates.ts";
import { lendingUrl, parseShareLending } from "../_shared/nse-share-lending.ts";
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
const LENDING = "nse_share_lending";
const RATES = "nse_margin_rates";
const DATASETS = ["margin", "issues", "lending", "rates"] as const;
type Dataset = typeof DATASETS[number];
const CHUNK = 500;
const KEEP_DAYS = 90;
/** A week back heals missed runs; the most one call may be asked to backfill. */
const DEFAULT_DAYS = 7;
const MAX_DAYS = KEEP_DAYS;
/** For each of the two daily files, so one catching up leaves time for the rest. */
const DAYS_BUDGET_MS = 50_000;
/** The rate file of the last session is at most this old, over the longest run of holidays. */
const RATES_BACK_DAYS = 7;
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

/** One day's file, or null when NSE has none for it (a holiday, or not published yet). */
async function dayFile(url: string): Promise<Uint8Array | null> {
  const res = await fetch(url, { headers: NSE_HEADERS, signal: AbortSignal.timeout(30_000) });
  if (res.ok) return new Uint8Array(await res.arrayBuffer());
  await res.body?.cancel();
  if (res.status === 404) return null;
  throw new Error(`HTTP ${res.status}`);
}

async function storeMarginDay(db: Db, day: string, observation: SyncObservation): Promise<number> {
  const bytes = await dayFile(marginUrl(day));
  if (!bytes) return 0;
  const csv = await unzipFirstFile(bytes).catch(() => {
    throw new Error(`the file is cut or not ready (${bytes.length} bytes, not a complete zip)`);
  });
  const { totals, rows } = parseMarginFunding(csv, day);
  await upsert(db, FUNDING, rows, "symbol,as_of", observation);
  // Written last: a day with totals is a day stored in full.
  await upsert(db, TOTALS, [totals], "as_of", observation);
  return rows.length;
}

/** A day is under 500 rows, so it is stored in one write: whole or not at all. */
async function storeLendingDay(db: Db, day: string, observation: SyncObservation): Promise<number> {
  const bytes = await dayFile(lendingUrl(day));
  if (!bytes) return 0;
  const rows = parseShareLending(new TextDecoder().decode(bytes), day);
  await upsert(db, LENDING, rows, "symbol,as_of,returns_on", observation);
  return rows.length;
}

type DailyFile = { name: string; key: Dataset; tables: string[]; stored: (db: Db, since: string) => Promise<string[]>; store: typeof storeMarginDay };

const daysIn = (data: unknown): string[] => [...new Set(((data ?? []) as { as_of: string }[]).map((r) => r.as_of))];
const MARGIN: DailyFile = {
  name: "margin funding", key: "margin", tables: [FUNDING, TOTALS], store: storeMarginDay,
  stored: async (db, since) => {
    const { data, error } = await db.from(TOTALS).select("as_of").gte("as_of", since);
    if (error) throw new Error(`${TOTALS}: ${error.message}`);
    return daysIn(data);
  },
};
const LENT: DailyFile = {
  name: "share lending", key: "lending", tables: [LENDING], store: storeLendingDay,
  stored: async (db, since) => daysIn(await allPages((a, b) => db.from(LENDING).select("as_of").gte("as_of", since).order("as_of").order("symbol").order("returns_on").range(a, b))),
};

/** Each of the last days not held yet, oldest first; days past the ones kept are dropped. */
async function syncDays(db: Db, observation: SyncObservation, days: number, file: DailyFile): Promise<Outcome> {
  const now = Date.now();
  const stored = new Set(await file.stored(db, daysAgo(now, days)));
  const todo = Array.from({ length: days }, (_, i) => daysAgo(now, days - i)).filter((d) => !stored.has(d));
  const outcome: Outcome = { written: 0, failed: [] };
  for (const day of todo) {
    if (Date.now() - now > DAYS_BUDGET_MS) break;
    try {
      outcome.written += await file.store(db, day, observation);
    } catch (e) {
      outcome.failed.push(`${file.name} ${day}: ${errorText(e)}`);
      observation.recordFailure(file.key, 1);
    }
    await sleep(NSE_DELAY_MS);
  }
  for (const table of file.tables) {
    const { error } = await db.from(table).delete().lt("as_of", daysAgo(now, KEEP_DAYS));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  return outcome;
}

/** The newest day's rates in place of the day before's; a stock no longer in the file is dropped. */
async function syncRates(db: Db, observation: SyncObservation): Promise<Outcome> {
  const now = Date.now();
  try {
    for (let back = 0; back <= RATES_BACK_DAYS; back++) {
      const day = daysAgo(now, back);
      const bytes = await dayFile(marginRatesUrl(day));
      if (!bytes) { await sleep(NSE_DELAY_MS); continue; }
      const rows = parseMarginRates(new TextDecoder().decode(bytes), day);
      if (rows.length === 0) throw new Error(`no rates in the file for ${day}`);
      await upsert(db, RATES, rows, "symbol", observation);
      const { error } = await db.from(RATES).delete().lt("as_of", day);
      if (error) throw new Error(`${RATES}: ${error.message}`);
      return { written: rows.length, failed: [] };
    }
    throw new Error(`no file in ${RATES_BACK_DAYS} days`);
  } catch (e) {
    observation.recordFailure("rates", 1);
    return { written: 0, failed: [`margin rates: ${errorText(e)}`] };
  }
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
  const wanted: readonly Dataset[] = dataset === "all" ? DATASETS : DATASETS.filter((d) => d === dataset);
  if (wanted.length === 0) return json({ ok: false, error: "unknown dataset" }, 400);

  const observation = new SyncObservation(db, `nse-extras-${dataset}`);
  await observation.open({ dataset });
  try {
    const days = Math.min(Math.max(Math.floor(Number(body.days) || DEFAULT_DAYS), 1), MAX_DAYS);
    const read: Record<Dataset, () => Promise<Outcome>> = {
      margin: () => syncDays(db, observation, days, MARGIN),
      issues: () => syncIssues(db, observation, nseDayParam(body.from), nseDayParam(body.to)),
      lending: () => syncDays(db, observation, days, LENT),
      rates: () => syncRates(db, observation),
    };
    const outcomes: Partial<Record<Dataset, Outcome>> = {};
    for (const name of wanted) outcomes[name] = await read[name]();
    const failed = wanted.flatMap((name) => outcomes[name]?.failed ?? []);
    const written = wanted.reduce((sum, name) => sum + (outcomes[name]?.written ?? 0), 0);
    const blocked = written === 0 && failed.length > 0;
    const count = (name: Dataset) => outcomes[name]?.written ?? null;
    await observation.close({ status: blocked ? "failed" : "ok", detail: { written, failed }, error: blocked ? failed.slice(0, 5).join("; ") : undefined });
    return json({ ok: !blocked, marginRows: count("margin"), issues: count("issues"), lendingRows: count("lending"), rates: count("rates"), failed }, blocked ? 502 : 200);
  } catch (e) {
    const message = errorText(e);
    await observation.close({ status: "failed", error: message });
    return json({ ok: false, error: message }, 500);
  }
});
