// Finds SEBI enforcement orders and corporate-action filings for each tracked
// stock and stores them in sebi_actions.
//
// Trigger: the VPS. Since mid-December 2026 SEBI's listing answers the edge runtime's
// Deno fetch with HTTP 530 while Node's fetch from the same host gets 200 (the BSE
// pattern), so scripts/host-sebi-actions.mts asks this function for a "plan", fetches
// the searches itself, and posts the pages back ("ingest"); parsing, matching and the
// upsert stay here. A body without a mode still runs the old all-in-one fetch.
// Protected by SYNC_SECRET; writes use the service-role key.
//
// Four searches per stock - orders, buybacks, open offers, rights issues - on a
// cursor through the universe (sync_cursors job "sebi-actions"), so each run
// is bounded and the whole universe is covered every few days. Each search
// returns SEBI's newest 25 matches; results are kept only when their title
// names the company.

import { createClient } from "npm:@supabase/supabase-js@2";
import { SEBI_LISTING_URL, actionsForStock, parseSebiRows, searchName, sebiSearchRequest, type SebiAction, type SebiActionCategory } from "../_shared/sebi-actions.ts";

const JOB = "sebi-actions";
const STOCKS_PER_RUN = Number(Deno.env.get("SEBI_ACTIONS_PER_RUN") ?? "20");
const RUN_BUDGET_MS = 110_000;
const PACING_MS = 300;
const LISTING_URL = SEBI_LISTING_URL;

const SEARCHES: { category: SebiActionCategory; sid: number; ssid: number }[] = [
  { category: "order", sid: 2, ssid: 9 },
  { category: "buyback", sid: 3, ssid: 22 },
  { category: "open_offer", sid: 3, ssid: 20 },
  { category: "rights_issue", sid: 3, ssid: 16 },
];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function search(sid: number, ssid: number, query: string): Promise<string> {
  const { body, headers } = sebiSearchRequest(sid, ssid, query);
  const response = await fetch(LISTING_URL, { method: "POST", headers, body, signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error(`SEBI search sid=${sid} ssid=${ssid}: HTTP ${response.status}`);
  return response.text();
}

type Stock = { symbol: string; name: string };
type Found = SebiAction & { symbol: string };
type Client = ReturnType<typeof createClient>;

/** The universe with SEBI-style legal names, and where the cursor left off. */
async function loadUniverse(supabase: Client): Promise<{ stocks: Stock[]; start: number }> {
  const [{ data: universe, error: uErr }, { data: profiles }, { data: cursorRow }] = await Promise.all([
    supabase.from("screener_stocks").select("symbol,name").order("symbol"),
    supabase.from("stock_profiles").select("symbol,company_name"),
    supabase.from("sync_cursors").select("cursor").eq("job", JOB).maybeSingle(),
  ]);
  if (uErr) throw new Error(uErr.message);
  // IndianAPI's full legal name where we have it: the screener's is often
  // abbreviated ("Life Insurance Corp"), and SEBI titles use the legal name.
  const fullName = new Map((profiles ?? []).filter((p) => p.company_name).map((p) => [p.symbol, p.company_name as string]));
  const stocks = (universe ?? []).map((r: { symbol: string; name: string }) => ({ symbol: r.symbol, name: fullName.get(r.symbol) ?? r.name }));
  const start = cursorRow?.cursor ? stocks.findIndex((s) => s.symbol === cursorRow.cursor) + 1 : 0;
  return { stocks, start };
}

async function store(supabase: Client, found: Found[]): Promise<string | null> {
  if (found.length === 0) return null;
  const now = new Date().toISOString();
  const rows = [...new Map(found.map((a) => [`${a.symbol}|${a.url}`, a])).values()]
    .map((a) => ({ symbol: a.symbol, category: a.category, kind: a.kind, title: a.title, filed_on: a.filed_on, url: a.url, fetched_at: now }));
  const { error } = await supabase.from("sebi_actions").upsert(rows, { onConflict: "symbol,url" });
  return error ? `write: ${error.message}` : null;
}

/** Move the cursor past the last stock fully searched; the end of the universe starts the next pass from the top. */
async function advance(supabase: Client, stocks: Stock[], lastDone: string | null): Promise<boolean> {
  const atEnd = lastDone !== null && stocks.findIndex((s) => s.symbol === lastDone) === stocks.length - 1;
  if (lastDone) {
    await supabase.from("sync_cursors").upsert({ job: JOB, cursor: atEnd ? null : lastDone, updated_at: new Date().toISOString() }, { onConflict: "job" });
  }
  return atEnd;
}

const countByCategory = (found: Found[]) => found.reduce<Record<string, number>>((acc, a) => ({ ...acc, [a.category]: (acc[a.category] ?? 0) + 1 }), {});

/** Pages the host fetched: [{ symbol, category, html }] for whole stocks, in universe order. */
async function ingest(supabase: Client, payload: { pages?: unknown }): Promise<Response> {
  const pages = Array.isArray(payload.pages) ? payload.pages : [];
  const { stocks } = await loadUniverse(supabase);
  const names = new Map(stocks.map((s) => [s.symbol, s.name]));
  const categories = new Set(SEARCHES.map((x) => x.category as string));
  const found: Found[] = [];
  const done: string[] = [];
  for (const page of pages as Array<{ symbol?: unknown; category?: unknown; html?: unknown }>) {
    const symbol = String(page.symbol ?? "");
    const name = names.get(symbol);
    if (!name || !categories.has(String(page.category)) || typeof page.html !== "string") continue;
    for (const action of actionsForStock(parseSebiRows(page.html), page.category as SebiActionCategory, name)) found.push({ ...action, symbol });
    if (!done.includes(symbol)) done.push(symbol);
  }
  const writeError = await store(supabase, found);
  if (writeError) return json({ error: writeError }, 500);
  // The cursor follows universe order, so it moves to the furthest stock the host completed.
  const lastDone = done.sort((a, b) => stocks.findIndex((s) => s.symbol === a) - stocks.findIndex((s) => s.symbol === b)).at(-1) ?? null;
  const atEnd = await advance(supabase, stocks, lastDone);
  return json({ ok: true, stocks: done.length, found: found.length, byCategory: countByCategory(found), cursor: atEnd ? null : lastDone });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const payload = await req.json().catch(() => ({})) as { mode?: string; pages?: unknown };

  let universe: { stocks: Stock[]; start: number };
  try {
    if (payload.mode === "ingest") return await ingest(supabase, payload);
    universe = await loadUniverse(supabase);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
  const { stocks, start } = universe;
  const batch = stocks.slice(start, start + STOCKS_PER_RUN);

  // The host fetches these: each stock's search text and the listing URL's form fields.
  if (payload.mode === "plan") {
    return json({ url: LISTING_URL, searches: SEARCHES, stocks: batch.map((s) => ({ symbol: s.symbol, query: searchName(s.name) })) });
  }

  const started = Date.now();
  const found: Found[] = [];
  const failures: { symbol: string; category: string; reason: string }[] = [];
  let lastDone: string | null = null;

  for (const stock of batch) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const failedBefore = failures.length;
    for (const { category, sid, ssid } of SEARCHES) {
      try {
        const rows = parseSebiRows(await search(sid, ssid, searchName(stock.name)));
        for (const action of actionsForStock(rows, category, stock.name)) found.push({ ...action, symbol: stock.symbol });
      } catch (error) {
        failures.push({ symbol: stock.symbol, category, reason: error instanceof Error ? error.message : String(error) });
      }
      await sleep(PACING_MS);
    }
    // Every search of a stock failed: SEBI's listing is down (it answered 404 to a whole batch on
    // 10 Dec 2026, then recovered). Stop instead of hammering it; the cursor stays, the batch retries.
    if (failures.length - failedBefore === SEARCHES.length) break;
    lastDone = stock.symbol;
  }

  const writeError = await store(supabase, found);
  if (writeError) return json({ error: writeError }, 500);
  const atEnd = await advance(supabase, stocks, lastDone);
  const status = batch.length > 0 && lastDone === null ? 500 : 200;
  return json({ ok: status === 200, stocks: batch.map((s) => s.symbol), found: found.length, byCategory: countByCategory(found), failures: failures.slice(0, 10), cursor: atEnd ? null : lastDone }, status);
});
