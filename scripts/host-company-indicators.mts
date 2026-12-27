// Fetches the monthly figures regulators and industry bodies publish about listed companies
// and hands them to sync-monthly-data, which parses and stores them (company_indicators):
//
//   Life Insurance Council     www.lifeinscouncil.org, New Business Performance (ASP.NET form)
//   General Insurance Council  www.gicouncil.in, segment-wise report (xlsx, decoded here)
//   Reserve Bank of India      www.rbi.org.in/Scripts/ATMView.aspx, bank-wise card statistics
//
// AMFI's fund house averages come from .github/workflows/blocked-sources-sync.yml: AMFI
// does not answer this host.
//
// Run: node --experimental-strip-types scripts/host-company-indicators.mts [--backfill] [--dry]
//   default     the newest 2 months of each
//   --backfill  32 months (back to April 2024)
//   --dry       parse locally and print counts; nothing is posted (needs no secrets)
// Env: SUPABASE_ANON_KEY, MARKET_SYNC_SECRET, SYNC_URL (default the local stack).
import * as XLSX from "@e965/xlsx";
import { type Indicator, parseCardStatistics, parseGeneralPremium, parseLifePremium } from "../supabase/functions/_shared/company-indicators.ts";

const SYNC_URL = process.env.SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-monthly-data";
const backfill = process.argv.includes("--backfill");
const dry = process.argv.includes("--dry");
const MONTHS_WANTED = backfill ? 32 : 2;
// A month is published two to eight weeks after it ends, so the newest are looked for this far back.
const MONTHS_LATE = 3;
const POST_CHUNK = 4;
const FETCH_TIMEOUT_MS = 40_000;
const DELAY_MS = 1_000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 sphpnp-market-monitor/1.0 (+https://www.sphpnp.com)";
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

type Month = { year: number; month: number };
type GeneralReport = { month: string; grid: unknown[][] };
type Payload = { life_html?: string[]; general?: GeneralReport[]; cards_html?: string[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = new Date();
const monthsBack = (count: number): Month[] => Array.from({ length: count }, (_, i) => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1 - i, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
});

async function get(url: string, init: RequestInit = {}): Promise<Response | null> {
  await sleep(DELAY_MS);
  try {
    const res = await fetch(url, { ...init, headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...init.headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (res.ok) return res;
    if (res.status !== 404) console.log(`${new URL(url).pathname}: HTTP ${res.status}`);
  } catch (e) {
    console.log(`${new URL(url).pathname}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return null;
}

// The council's page is a form: choosing a year fills in that year's months, and a button loads one.
async function lifePages(wanted: number): Promise<string[]> {
  const url = "https://www.lifeinscouncil.org/industry%20information/NewBusinessPerformance";
  const YEAR = "ctl00$MainContent$drplistyear", MONTH = "ctl00$MainContent$drplistmonth";
  const post = async (page: string, fields: Record<string, string>): Promise<string | null> => {
    const hidden = (name: string) => new RegExp(`id="${name}" value="([^"]*)"`).exec(page)?.[1] ?? "";
    const body = new URLSearchParams({
      __EVENTTARGET: "", __EVENTARGUMENT: "", __LASTFOCUS: "", __VIEWSTATE: hidden("__VIEWSTATE"),
      __VIEWSTATEGENERATOR: hidden("__VIEWSTATEGENERATOR"), __EVENTVALIDATION: hidden("__EVENTVALIDATION"), ...fields,
    });
    return (await get(url, { method: "POST", body }))?.text() ?? null;
  };
  let page = (await (await get(url))?.text()) ?? null;
  let year = 0;
  const pages: string[] = [];
  for (const m of monthsBack(wanted + MONTHS_LATE)) {
    if (!page || pages.length === wanted) break;
    if (m.year !== year) {
      // The form refuses a month it did not offer, and its "nothing chosen" value differs between pages.
      const none = /drplistmonth"[\s\S]*?<option[^>]*value="([^"]*)"/.exec(page)?.[1] ?? "";
      page = await post(page, { __EVENTTARGET: YEAR, [YEAR]: String(m.year % 100), [MONTH]: none });
      year = m.year;
      if (!page) break;
    }
    const option = new RegExp(`<option[^>]*value="(${MONTH_NAMES[m.month].slice(0, 3)}[^"]*)"`, "i").exec(page)?.[1];
    if (!option) continue; // not published yet
    page = await post(page, { [YEAR]: String(year % 100), [MONTH]: option, "ctl00$MainContent$btngetdata": "Get Data" });
    if (page && parseLifePremium(page).length > 0) pages.push(page);
    else console.log(`life ${m.year}-${m.month + 1}: layout not recognised, skipped`);
  }
  return pages;
}

async function generalReports(wanted: number): Promise<GeneralReport[]> {
  const reports: GeneralReport[] = [];
  for (const m of monthsBack(wanted + MONTHS_LATE)) {
    if (reports.length === wanted) break;
    const base = `https://www.gicouncil.in/Industry%20Statistics/Segmentwise%20report/Year_${m.year}/segment_`;
    const name = MONTH_NAMES[m.month];
    for (const spelt of [name, name[0].toUpperCase() + name.slice(1)]) {
      const res = await get(`${base}${spelt}_${m.year}.xlsx`);
      // A month that is not there yet comes back as the site's home page.
      if (!res || /html/i.test(res.headers.get("content-type") ?? "")) continue;
      const book = XLSX.read(new Uint8Array(await res.arrayBuffer()));
      const sheet = book.Sheets[book.SheetNames.find((s) => /segment/i.test(s)) ?? book.SheetNames[0]];
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null }).slice(0, 200);
      const report = { month: `${m.year}-${String(m.month + 1).padStart(2, "0")}-01`, grid };
      if (parseGeneralPremium(report).length > 0) reports.push(report);
      else console.log(`general ${m.year}-${m.month + 1}: layout not recognised, skipped`);
      break;
    }
  }
  return reports;
}

async function cardPages(wanted: number): Promise<string[]> {
  const url = "https://www.rbi.org.in/Scripts/ATMView.aspx";
  const list = (await (await get(url))?.text()) ?? "";
  const newest = Math.max(0, ...[...list.matchAll(/atmid=(\d+)/gi)].map((m) => Number(m[1])));
  const pages: string[] = [];
  // Reports are numbered one a month, so older ones are reached by counting down.
  for (let id = newest; id > Math.max(0, newest - wanted); id--) {
    const html = await (await get(`${url}?atmid=${id}`))?.text();
    if (html && parseCardStatistics(html).length > 0) pages.push(html);
    else console.log(`cards ${id}: layout not recognised, skipped`);
  }
  return pages;
}

const chunks = <T,>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / POST_CHUNK) }, (_, i) => list.slice(i * POST_CHUNK, (i + 1) * POST_CHUNK));

async function send(payload: Payload): Promise<boolean> {
  const res = await fetch(SYNC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY ?? ""}`, "x-sync-secret": process.env.MARKET_SYNC_SECRET ?? "" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  });
  console.log(`post: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.ok;
}

const [life, general, cards] = await Promise.all([lifePages(MONTHS_WANTED), generalReports(MONTHS_WANTED), cardPages(MONTHS_WANTED)]);
const newest = (rows: Indicator[]) => rows.map((r) => r.points[0][0]).sort().at(-1) ?? "none";
console.log(`fetched ${JSON.stringify({
  life: [life.length, newest(life.flatMap(parseLifePremium))], general: [general.length, newest(general.flatMap(parseGeneralPremium))],
  cards: [cards.length, newest(cards.flatMap(parseCardStatistics))],
})}`);
if (dry) process.exit(0);

let ok = life.length > 0 && general.length > 0 && cards.length > 0;
for (const part of chunks(life)) ok = (await send({ life_html: part })) && ok;
for (const part of chunks(general)) ok = (await send({ general: part })) && ok;
for (const part of chunks(cards)) ok = (await send({ cards_html: part })) && ok;
if (!ok) process.exit(1);
