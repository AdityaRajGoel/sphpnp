// Fetches each tracked stock's BSE company profile (CorpInfoNew and ComHeadernew) from the VPS
// host and hands the raw responses to sync-company-profile, which parses and writes them.
//
// Same split and same reason as host-bse-announcements.mts: api.bseindia.com's CDN refuses the
// edge runtime's Deno fetch (403) but answers Node with BSE's own site as Referer. This script
// only fetches and POSTs; which stocks are due (never fetched, or checked over 7 days ago) is
// the function's "plan", so the daily cron is cheap once a week's pass is done, and a stock that
// failed is simply planned again tomorrow. An unchanged profile is skipped by the function.
//
// Politeness: one request at a time, a second apart (two requests per stock), at most MAX_STOCKS
// a run, stopping if BSE refuses several stocks in a row.

import { BSE_HEADERS } from "../supabase/functions/_shared/bse.ts";

const FN_URL = process.env.PROFILE_SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-company-profile";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.SYNC_SECRET ?? "";
const MAX_STOCKS = Number(process.env.MAX_STOCKS ?? 400);
const PACE_MS = 1_000;
const MAX_CONSECUTIVE_FAILURES = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Plan = { ok: boolean; batch: { symbol: string; corpUrl: string; headerUrl: string }[] };

async function call(body: Record<string, unknown>): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(FN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON_KEY}`, "x-sync-secret": SYNC_SECRET },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  try { return { status: res.status, data: JSON.parse(text) }; } catch { return { status: res.status, data: { error: text.slice(0, 200) } }; }
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { ...BSE_HEADERS, Origin: "https://www.bseindia.com" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return JSON.parse(await res.text());
}

const plan = await call({ mode: "plan" });
const data = plan.data as unknown as Plan;
if (plan.status !== 200 || !Array.isArray(data.batch)) {
  console.log(`plan failed (${plan.status}): ${JSON.stringify(plan.data).slice(0, 200)}`);
  process.exit(1);
}

let done = 0, changed = 0, failed = 0, inARow = 0;
for (const { symbol, corpUrl, headerUrl } of data.batch.slice(0, MAX_STOCKS)) {
  let error: string | undefined;
  try {
    const corp = await getJson(corpUrl);
    await sleep(PACE_MS);
    // The header is a bonus (industry path); a stock without it still gets its profile.
    const header = await getJson(headerUrl).catch(() => null);
    const res = await call({ mode: "ingest", symbol, corp, header });
    if (res.status !== 200) error = `ingest ${res.status}: ${String(res.data.error ?? "").slice(0, 100)}`;
    else if (res.data.changed) changed++;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  done++;
  if (error) {
    failed++;
    inARow++;
    console.log(`${symbol}: ${error}`);
    if (inARow >= MAX_CONSECUTIVE_FAILURES) {
      console.log(`stopping: ${inARow} stocks failed in a row`);
      process.exitCode = 1;
      break;
    }
  } else {
    inARow = 0;
  }
  await sleep(PACE_MS);
}
console.log(`${done} of ${data.batch.length} due stocks read, ${changed} profiles changed, ${failed} failed`);
