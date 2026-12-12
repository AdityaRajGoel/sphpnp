// Fetches four official monthly datasets from this host and hands them to
// sync-monthly-data, which parses, validates and writes them:
//
//   AMFI monthly report workbooks (xls)  portal.amfiindia.com/spages/am<mon><year>repo.xls
//   AMFI SIP page                        www.amfiindia.com/mutual-fund
//   NSDL FPI monthly by asset class      www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx?RptType=6
//   CDSL investor accounts               www.cdslindia.com/About/OurBusiness.aspx
//
// Why the host: the workbooks are binary xls, decoded here with @e965/xlsx (the only reader of
// them), and NSDL refuses the edge runtime. Only the first sheet of a workbook is posted, as rows
// of cells; the function reads it by header text because AMFI's layout shifts month to month.
//
// Run: node --experimental-strip-types scripts/host-monthly-data.mts [--backfill] [--dry]
//   default   latest 3 AMFI months, this and last calendar year of FPI
//   --backfill  25 AMFI months and three FPI years
//   --dry     parse locally and print counts; nothing is posted (needs no secrets)
// Env: SUPABASE_ANON_KEY, MARKET_SYNC_SECRET, SYNC_URL (default the local stack).
// NSDL's own depository site (nsdl.co.in) times out from here, so demat counts are CDSL only.

import * as XLSX from "@e965/xlsx";
import {
  amfiReportUrl, parseAmfiMonthlyGrid, parseAmfiSip, parseCdslAccounts, parseFpiMonthly,
} from "../supabase/functions/_shared/monthly-datasets.ts";

const SYNC_URL = process.env.SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-monthly-data";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.MARKET_SYNC_SECRET ?? "";
const backfill = process.argv.includes("--backfill");
const dry = process.argv.includes("--dry");

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 sphpnp-market-monitor/1.0 (+https://www.sphpnp.com)";
const FETCH_TIMEOUT_MS = 40_000;
const DELAY_MS = 1_200;
const AMFI_MONTHS = backfill ? 25 : 3;
const FPI_YEARS = backfill ? 3 : 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, init: RequestInit = {}): Promise<Response | null> {
  try {
    const res = await fetch(url, { ...init, headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...init.headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (res.ok) return res;
    console.log(`${new URL(url).pathname}: HTTP ${res.status}`);
  } catch (e) {
    console.log(`${new URL(url).pathname}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return null;
}

// --- AMFI workbooks: newest month first; a month AMFI has not published yet answers 404 ----
const amfi: { grid: unknown[][] }[] = [];
const now = new Date();
for (let back = 0; back < AMFI_MONTHS; back++) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  const res = await get(amfiReportUrl(d.getUTCFullYear(), d.getUTCMonth()));
  await sleep(DELAY_MS);
  if (!res) continue;
  const book = XLSX.read(new Uint8Array(await res.arrayBuffer()));
  const sheet = book.Sheets[book.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });
  if (parseAmfiMonthlyGrid(grid).length === 0) { console.log(`amfi ${d.toISOString().slice(0, 7)}: layout not recognised, skipped`); continue; }
  amfi.push({ grid });
}

// --- AMFI SIP page ------------------------------------------------------------------------
const sipHtml = (await (await get("https://www.amfiindia.com/mutual-fund"))?.text()) ?? "";
await sleep(DELAY_MS);

// --- NSDL FPI monthly: the page shows one calendar year; the year selector is an ASP.NET postback ----
const FPI_URL = "https://www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx?RptType=6";
const fpiHtml: string[] = [];
const first = await (await get(FPI_URL))?.text();
if (first) {
  fpiHtml.push(first);
  const field = (name: string) => new RegExp(`id="${name}" value="([^"]*)"`).exec(first)?.[1] ?? "";
  for (let back = 1; back < FPI_YEARS; back++) {
    await sleep(DELAY_MS);
    const form = new URLSearchParams({
      __EVENTTARGET: "ddl", __EVENTARGUMENT: "", __LASTFOCUS: "", ddl: String(now.getUTCFullYear() - back),
      __VIEWSTATE: field("__VIEWSTATE"), __VIEWSTATEGENERATOR: field("__VIEWSTATEGENERATOR"), __EVENTVALIDATION: field("__EVENTVALIDATION"),
    });
    const res = await get(FPI_URL, { method: "POST", body: form, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    if (res) fpiHtml.push(await res.text());
  }
}
await sleep(DELAY_MS);

// --- CDSL ---------------------------------------------------------------------------------
const cdslHtml = (await (await get("https://www.cdslindia.com/About/OurBusiness.aspx"))?.text()) ?? "";

const counts = {
  amfi_months: amfi.length,
  amfi_rows: amfi.reduce((n, r) => n + parseAmfiMonthlyGrid(r.grid).length, 0),
  sip_months: parseAmfiSip(sipHtml).length,
  fpi_months: fpiHtml.reduce((n, h) => n + parseFpiMonthly(h).length, 0),
  cdsl: parseCdslAccounts(cdslHtml)?.as_of ?? "none",
};
console.log(`fetched ${JSON.stringify(counts)}`);
if (dry) process.exit(0);

const res = await fetch(SYNC_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON_KEY}`, "x-sync-secret": SYNC_SECRET },
  body: JSON.stringify({ amfi, sip_html: sipHtml, fpi_html: fpiHtml, cdsl_html: cdslHtml }),
  signal: AbortSignal.timeout(120_000),
});
console.log(`post: ${res.status} ${(await res.text()).slice(0, 300)}`);
if (!res.ok) process.exit(1);
