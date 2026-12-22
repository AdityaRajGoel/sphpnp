// Local, one-page-at-a-time fetch of source "a" company pages (that source blocks data-centre
// IPs, so this runs from a home connection). Writes JSONL rows shaped like the
// sync-unlisted-profiles upsert; touches no database or server. Resumable via progress.json.
//   node --experimental-strip-types --no-warnings scripts/fetch-unlisted-profiles-local.mts
// Env: MAX_MINUTES (default 8) stops cleanly so a run can be resumed in chunks;
// UNLISTED_SOURCE_* as in functions.env, for the filter on the price services' names.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { requirePrivateSources } from "../supabase/functions/_shared/private-sources.ts";
import { parseProfileA } from "../supabase/functions/_shared/unlisted-profile.ts";
import { SOURCE_A_SITEMAP, shapeRow, sitemapCompanyUrls } from "./lib/unlisted-local.mts";

const DIR = "/Users/adityarajgoel/Documents/Repo/Website/sphpnp-logo-staging/unlisted-a";
const OUT = `${DIR}/profiles.jsonl`;
const PROGRESS = `${DIR}/progress.json`;
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const SPACING_MS = 2000;
const TIMEOUT_MS = 20_000;
const MAX_CONSECUTIVE_ERRORS = 5;
const budgetMs = Number(process.env.MAX_MINUTES ?? 8) * 60_000;

interface Progress { saved: string[]; failed: Record<string, string> }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

requirePrivateSources();
mkdirSync(DIR, { recursive: true });
const progress: Progress = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, "utf8")) : { saved: [], failed: {} };
const savePath = () => writeFileSync(PROGRESS, JSON.stringify(progress));

const urls = sitemapCompanyUrls(await getText(SOURCE_A_SITEMAP));
const doneSet = new Set(progress.saved);
// Permanent "parsed nothing" failures are skipped on rerun; HTTP failures are retried.
const todo = urls.filter((u) => !doneSet.has(u) && !(progress.failed[u] ?? "").startsWith("parsed nothing"));
console.log(`sitemap company urls: ${urls.length}; already saved: ${doneSet.size}; to do: ${todo.length}`);

const started = Date.now();
let processed = 0;
let consecutive = 0;
let stopped = "";
for (const url of todo) {
  if (Date.now() - started > budgetMs) { stopped = "time budget reached (resume by rerunning)"; break; }
  try {
    const row = shapeRow(url, parseProfileA(await getText(url)));
    if (!row) {
      progress.failed[url] = "parsed nothing (markup likely changed or no company)";
    } else {
      appendFileSync(OUT, JSON.stringify(row) + "\n");
      progress.saved.push(url);
      delete progress.failed[url];
    }
    consecutive = 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    progress.failed[url] = msg;
    consecutive++;
    if (consecutive >= MAX_CONSECUTIVE_ERRORS) stopped = `stopped after ${consecutive} consecutive errors (last: ${msg})`;
  }
  processed++;
  savePath();
  if (processed % 10 === 0) console.log(`${processed}/${todo.length} this run; saved ${progress.saved.length}/${urls.length}; failed ${Object.keys(progress.failed).length}`);
  if (stopped) break;
  await sleep(SPACING_MS);
}
savePath();
console.log(`${stopped || "finished"}; saved ${progress.saved.length}/${urls.length}; failed ${Object.keys(progress.failed).length}`);
