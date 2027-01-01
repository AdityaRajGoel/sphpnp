// Per-stock NSE disclosures for the whole tracked universe: corporate actions
// (dividends, splits, bonuses), each quarter's shareholding-pattern filing, and
// insider trades. Light JSON calls per stock, plus the XBRL of each new insider
// filing (capped by MAX_NEW_FILINGS); the pass loops until `wrapped`.
//
// Trigger: GitHub Actions (.github/workflows/free-sources-sync.yml), which
// calls again until the response says `wrapped`. Protected by SYNC_SECRET.

import { createClient } from "npm:@supabase/supabase-js@2";
import { NSE_DELAY_MS, NSE_HEADERS, fetchCorporateActions, fetchNseJsonText, parseCorporateActions, sleep } from "../_shared/nse.ts";
import { isXbrl, parseInsiderTrades, parseInsiderXbrl, parsePitFilings, parsePitWindow, parseShareholdingMaster, parseShpDetail, parseShpPledge } from "../_shared/nse-disclosures.ts";
import { cursorAfter, nextBatch } from "../_shared/batch-cursor.ts";
import { allPages } from "../_shared/paging.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const JOB = "nse-disclosures";
const BATCH_SIZE = 12;
const RUN_BUDGET_MS = 70_000;
/** Insider trades kept per stock: the latest disclosures, which is what the page shows. */
const MAX_TRADES = 100;
/**
 * The insider-trade window asked for. Without one NSE returns a company's
 * whole history - thousands of disclosures for a large bank - and a response
 * that size killed the worker mid-batch (2026-09-11).
 */
const TRADE_WINDOW_DAYS = 365;
/**
 * Since May 2026 corporates-pit stops at April and new disclosures are listed on
 * corporates-pit-gg, one XBRL per filing. New filings read per stock per run: a
 * few a day in steady state, and the first pass's backlog drains over a few nights.
 */
const PIT_GG_WINDOW_DAYS = 90;
const MAX_NEW_FILINGS = 4;
const nseDay = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;

async function nseJson(url: string): Promise<unknown> {
  return JSON.parse(await fetchNseJsonText(url));
}

/**
 * Insider trades for the whole market from one call: corporates-pit-gg without a
 * symbol lists every company's filings in a date window (NSE's own page does the
 * same). Filings not stored yet are read from their XBRL, newest first, until the
 * budget runs out; run again to drain a backlog. The per-stock walk below cannot
 * keep up: a pass takes days, and it was still on the Nov 2026 backlog.
 */
const WINDOW_BUDGET_MS = 120_000;
const ARCHIVE_DELAY_MS = 300;
const MAX_WINDOW_DAYS = 90;

/** Marks repeats and corrects a price typed as the value (migration 20270103140000). The trades are stored either way. */
async function checkInsiderTrades(supabase: ReturnType<typeof createClient>, scope: { p_symbols?: string[]; p_days?: number }) {
  const { data, error } = await supabase.rpc("repair_insider_trades", scope);
  if (error) console.error("insider trade check failed:", error.message);
  return error ? { check: error.message } : { check: (data ?? [])[0] ?? null };
}

async function syncInsiderWindow(supabase: ReturnType<typeof createClient>, days: number) {
  const from = new Date(Date.now() - days * 86_400_000);
  const filings = parsePitWindow(await nseJson(`https://www.nseindia.in/api/corporates-pit-gg?index=equities&from_date=${nseDay(from)}&to_date=${nseDay(new Date())}`));
  const stored = await allPages((a, b) => supabase.from("nse_insider_trades").select("disclosure_id").like("disclosure_id", "gg:%").gte("disclosed_at", from.toISOString()).order("disclosure_id").range(a, b));
  const seen = new Set(stored.map((r) => String(r.disclosure_id).split(":")[1]));
  const todo = filings.filter((f) => f.symbol && !seen.has(f.appId));
  const started = Date.now();
  const failures: string[] = [];
  let read = 0, trades = 0;
  for (const filing of todo) {
    if (Date.now() - started > WINDOW_BUDGET_MS) break;
    read++;
    const res = await fetch(filing.xbrlUrl, { headers: NSE_HEADERS, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) {
      failures.push(`HTTP ${res.status} ${filing.symbol} ${filing.appId}`);
    } else {
      const rows = parseInsiderXbrl(await res.text(), filing.symbol!, filing).map((t) => ({ ...t, fetched_at: new Date().toISOString() }));
      if (rows.length > 0) {
        const { error } = await supabase.from("nse_insider_trades").upsert(rows, { onConflict: "disclosure_id" });
        if (error) throw new Error(error.message);
        trades += rows.length;
      }
    }
    await sleep(ARCHIVE_DELAY_MS);
  }
  // ponytail: a filing whose XBRL 404s (newest ones often do for a while) or has no trade lines is retried every run; add a seen table if it piles up.
  const checked = await checkInsiderTrades(supabase, { p_days: days + 7 });
  return { ...checked, filings: filings.length, unread: todo.length - read, read, trades, failed: failures.length, failures: failures.slice(0, 10) };
}

/**
 * Dividends, bonuses, splits and rights for the whole market: one call each for the main
 * board and SME lists. The per-stock walk below covers only the tracked stocks, and a bonus
 * missing for any other stock reads as a crash on its page (sync-bhavcopy, LiteStockPage).
 */
const MAX_ACTION_DAYS = 400;
const ACTION_DAYS_AHEAD = 30;

async function syncActionsWindow(supabase: ReturnType<typeof createClient>, days: number) {
  const from = nseDay(new Date(Date.now() - days * 86_400_000));
  const to = nseDay(new Date(Date.now() + ACTION_DAYS_AHEAD * 86_400_000));
  const rows = new Map<string, Record<string, unknown>>();
  const fetchedAt = new Date().toISOString();
  for (const index of ["equities", "sme"]) {
    const list = parseCorporateActions(await nseJson(`https://www.nseindia.in/api/corporates-corporateActions?index=${index}&from_date=${from}&to_date=${to}`));
    for (const a of list) {
      rows.set(`${a.symbol}|${a.exDate}|${a.actionType}|${a.description}`, {
        symbol: a.symbol, ex_date: a.exDate, record_date: a.recordDate, action_type: a.actionType,
        value: a.value, description: a.description, source: "nse", fetched_at: fetchedAt,
      });
    }
    await sleep(NSE_DELAY_MS);
  }
  const all = [...rows.values()];
  for (let i = 0; i < all.length; i += 500) {
    const { error } = await supabase.from("fundamentals_corporate_actions").upsert(all.slice(i, i + 500), { onConflict: "symbol,ex_date,action_type,description" });
    if (error) throw new Error(error.message);
  }
  return { actions: all.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const started = Date.now();

  const body = (await req.json().catch(() => ({}))) as { dataset?: string; days?: number };
  if (body.dataset === "insider") {
    const days = Math.min(Math.max(Math.floor(Number(body.days) || 3), 1), MAX_WINDOW_DAYS);
    try {
      return json({ ok: true, days, ...(await syncInsiderWindow(supabase, days)) });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  if (body.dataset === "actions") {
    const days = Math.min(Math.max(Math.floor(Number(body.days) || 7), 1), MAX_ACTION_DAYS);
    try {
      return json({ ok: true, days, ...(await syncActionsWindow(supabase, days)) });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502);
    }
  }

  const { data: universe, error: uErr } = await supabase.from("screener_stocks").select("symbol").order("symbol");
  if (uErr) return json({ error: `universe: ${uErr.message}` }, 500);
  const symbols = (universe ?? []).map((r) => r.symbol as string).sort();
  const { data: cursorRow } = await supabase.from("sync_cursors").select("cursor").eq("job", JOB).maybeSingle();
  const previous = (cursorRow?.cursor as string | null) ?? null;
  const { batch, wrapped } = nextBatch(symbols, previous, BATCH_SIZE);

  const counts = { actions: 0, shareholding: 0, trades: 0, pledges: 0 };
  const failures: { symbol: string; part: string; reason: string }[] = [];
  let done = 0;

  for (const symbol of batch) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const fetchedAt = new Date().toISOString();

    try {
      const actions = await fetchCorporateActions(symbol);
      // Deduped on the conflict key: NSE repeats a row per series (EQ, BE), and
      // a repeated key in one INSERT rejects the whole statement.
      const rows = new Map<string, Record<string, unknown>>();
      for (const a of actions) {
        rows.set(`${a.exDate}|${a.actionType}|${a.description}`, {
          symbol, ex_date: a.exDate, record_date: a.recordDate, action_type: a.actionType,
          value: a.value, description: a.description, source: "nse", fetched_at: fetchedAt,
        });
      }
      if (rows.size > 0) {
        const { error } = await supabase.from("fundamentals_corporate_actions").upsert([...rows.values()], { onConflict: "symbol,ex_date,action_type,description" });
        if (error) throw new Error(error.message);
        counts.actions += rows.size;
      }
    } catch (e) {
      failures.push({ symbol, part: "corporate actions", reason: (e as Error).message });
    }
    await sleep(NSE_DELAY_MS);

    try {
      const filings = parseShareholdingMaster(
        await nseJson(`https://www.nseindia.com/api/corporate-share-holdings-master?index=equities&symbol=${encodeURIComponent(symbol)}`),
        symbol,
      );
      if (filings.length > 0) {
        const { error } = await supabase.from("nse_shareholding_filings")
          .upsert(filings.map((f) => ({ ...f, fetched_at: fetchedAt })), { onConflict: "symbol,quarter_end" });
        if (error) throw new Error(error.message);
        counts.shareholding += filings.length;
        // The promoter pledge and who owns the rest, once per quarter: only the newest filing, only until read.
        const latest = filings[0];
        const { data: row, error: rowError } = await supabase.from("nse_shareholding_filings").select("promoter_shares, detail").eq("symbol", symbol).eq("quarter_end", latest.quarter_end).maybeSingle();
        if (rowError) throw new Error(rowError.message);
        if (latest.xbrl_url && row && (row.promoter_shares === null || row.detail === null)) {
          await sleep(NSE_DELAY_MS);
          const res = await fetch(latest.xbrl_url, { headers: NSE_HEADERS, signal: AbortSignal.timeout(20_000) });
          if (!res.ok) throw new Error(`shareholding XBRL HTTP ${res.status}`);
          const xml = await res.text();
          if (!isXbrl(xml)) throw new Error("shareholding XBRL: the answer is not a filing");
          // No promoter total (a company with no promoter) is recorded as 0, and a filing with
          // nothing else to read as {}, so neither is fetched again every run.
          const pledge = row.promoter_shares !== null ? {} : parseShpPledge(xml) ?? { promoter_shares: 0, promoter_pledged_shares: null, promoter_pledged_pct: null };
          const { error: pErr } = await supabase.from("nse_shareholding_filings").update({ ...pledge, detail: parseShpDetail(xml) ?? {} }).eq("symbol", symbol).eq("quarter_end", latest.quarter_end);
          if (pErr) throw new Error(pErr.message);
          counts.pledges++;
        }
      }
    } catch (e) {
      failures.push({ symbol, part: "shareholding", reason: (e as Error).message });
    }
    await sleep(NSE_DELAY_MS);

    try {
      const trades = parseInsiderTrades(
        await nseJson(`https://www.nseindia.com/api/corporates-pit?index=equities&symbol=${encodeURIComponent(symbol)}&from_date=${nseDay(new Date(Date.now() - TRADE_WINDOW_DAYS * 86_400_000))}&to_date=${nseDay(new Date())}`),
        symbol,
      ).slice(0, MAX_TRADES);
      if (trades.length > 0) {
        const unique = [...new Map(trades.map((t) => [t.disclosure_id, { ...t, fetched_at: fetchedAt }])).values()];
        const { error } = await supabase.from("nse_insider_trades").upsert(unique, { onConflict: "disclosure_id" });
        if (error) throw new Error(error.message);
        counts.trades += unique.length;
      }
    } catch (e) {
      failures.push({ symbol, part: "insider trades", reason: (e as Error).message });
    }
    await sleep(NSE_DELAY_MS);

    try {
      const filings = parsePitFilings(
        await nseJson(`https://www.nseindia.com/api/corporates-pit-gg?index=equities&symbol=${encodeURIComponent(symbol)}&from_date=${nseDay(new Date(Date.now() - PIT_GG_WINDOW_DAYS * 86_400_000))}&to_date=${nseDay(new Date())}`),
        symbol,
      );
      const { data: stored } = await supabase.from("nse_insider_trades").select("disclosure_id").eq("symbol", symbol).like("disclosure_id", "gg:%");
      const seen = new Set((stored ?? []).map((r) => String(r.disclosure_id).split(":")[1]));
      // ponytail: a filing with no trade lines stores nothing and is re-read each run; add a seen-filings table if that shows up in the logs.
      for (const filing of filings.filter((f) => !seen.has(f.appId)).slice(0, MAX_NEW_FILINGS)) {
        await sleep(NSE_DELAY_MS);
        const res = await fetch(filing.xbrlUrl, { headers: NSE_HEADERS, signal: AbortSignal.timeout(20_000) });
        if (!res.ok) {
          failures.push({ symbol, part: "insider xbrl", reason: `HTTP ${res.status} ${filing.appId}` });
          continue;
        }
        const trades = parseInsiderXbrl(await res.text(), symbol, filing).map((t) => ({ ...t, fetched_at: fetchedAt }));
        if (trades.length === 0) continue;
        const { error } = await supabase.from("nse_insider_trades").upsert(trades, { onConflict: "disclosure_id" });
        if (error) throw new Error(error.message);
        counts.trades += trades.length;
      }
    } catch (e) {
      failures.push({ symbol, part: "insider filings", reason: (e as Error).message });
    }
    await sleep(NSE_DELAY_MS);
    done++;
    // Saved per stock, so a worker killed mid-batch resumes after the last
    // stock done instead of repeating the batch - and dying on it - forever.
    await supabase.from("sync_cursors").upsert({ job: JOB, cursor: batch[done - 1], updated_at: new Date().toISOString() }, { onConflict: "job" });
  }

  if (counts.trades > 0) await checkInsiderTrades(supabase, { p_symbols: batch.slice(0, done) });

  const finished = wrapped && done >= batch.length;
  await supabase.from("sync_cursors").upsert(
    { job: JOB, cursor: cursorAfter(previous, batch, done, wrapped), updated_at: new Date().toISOString() },
    { onConflict: "job" },
  );

  // Every part failing for every stock is NSE refusing us, not a quiet day.
  const blocked = done > 0 && failures.length >= done * 4;
  return json({ ok: !blocked, symbols: done, from: batch[0] ?? null, to: batch[done - 1] ?? null, wrapped: finished, ...counts, failed: failures.length, failures: failures.slice(0, 20) }, blocked ? 502 : 200);
});
