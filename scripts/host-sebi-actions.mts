// Runs SEBI's listing searches from the VPS host for sync-sebi-actions: asks the function
// for a "plan" (the next stocks on its cursor and the searches per stock), fetches each
// search with Node, and posts the pages back ("ingest"), where parsing and the upsert happen.
//
// Why: from mid-December 2026 SEBI answers the edge runtime's Deno fetch with HTTP 530,
// while Node's fetch from this host gets 200 with the same request (measured 18 Dec).
// The BSE announcements moved here for the same reason (scripts/host-bse-announcements.mts).
//
// Politeness: one request at a time, PACE_MS apart; a stock is posted only when all its
// searches answered, so a failing SEBI never moves the cursor past a stock.
import { SEBI_LISTING_URL, sebiSearchRequest } from "../supabase/functions/_shared/sebi-actions.ts";

const FN_URL = process.env.SEBI_SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-sebi-actions";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.MARKET_SYNC_SECRET ?? "";
const PACE_MS = 800;
const TIMEOUT_MS = 25_000;

type Plan = { searches: Array<{ category: string; sid: number; ssid: number }>; stocks: Array<{ symbol: string; query: string }> };
type Page = { symbol: string; category: string; html: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callFunction(body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(FN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "x-sync-secret": SYNC_SECRET },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function searchPage(sid: number, ssid: number, query: string): Promise<string> {
  const { body, headers } = sebiSearchRequest(sid, ssid, query);
  const res = await fetch(SEBI_LISTING_URL, { method: "POST", headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main(): Promise<void> {
  if (!SYNC_SECRET) throw new Error("MARKET_SYNC_SECRET is not set");
  const plan = await callFunction({ mode: "plan" });
  if (plan.status !== 200) throw new Error(`plan: HTTP ${plan.status} ${JSON.stringify(plan.json).slice(0, 200)}`);
  const { searches, stocks } = plan.json as unknown as Plan;
  const pages: Page[] = [];
  for (const stock of stocks) {
    const mine: Page[] = [];
    try {
      for (const s of searches) {
        mine.push({ symbol: stock.symbol, category: s.category, html: await searchPage(s.sid, s.ssid, stock.query) });
        await sleep(PACE_MS);
      }
    } catch (err) {
      // The cursor must not pass a stock with a missing search: stop at the first gap and
      // post what completed; the next run starts from this stock.
      console.log(`${stock.symbol}: ${err instanceof Error ? err.message : String(err)}`);
      break;
    }
    pages.push(...mine);
  }
  if (pages.length === 0) throw new Error(`no stock completed (of ${stocks.length} planned)`);
  const ingest = await callFunction({ mode: "ingest", pages });
  console.log(`fetched ${pages.length / searches.length} of ${stocks.length} stocks -> ${ingest.status} ${JSON.stringify(ingest.json).slice(0, 300)}`);
  if (ingest.status !== 200) process.exitCode = 1;
}

main().catch((err) => {
  console.log(`failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
