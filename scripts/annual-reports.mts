// Reads companies' annual reports for what they say about business abroad (foreign exchange earned and
// spent, sales by region), about large customers and about research. Posts the figures, never the
// document, to sync-annual-reports. Runs on a GitHub machine (.github/workflows/annual-reports.yml),
// which has a PDF reader; the server has none.
//
// The documents are BSE's own copies, at the links the stock pages already give. One is fetched at a
// time, with a pause after each. How the pages are read and checked: _shared/annual-report.ts.
//
// Run: node --experimental-strip-types scripts/annual-reports.mts [--limit 60] [--minutes 60] [--again] [--dry out.json]
//   --limit    how many reports to read, largest companies first (default 60)
//   --minutes  stop starting new ones after this long (default 60)
//   --again    also read reports read before, oldest reading first (after the reader improves)
//   --dry      take the list from REPORT_LIST (a file) and write the facts to a file; posts nothing
// Env: SYNC_URL, SUPABASE_ANON_KEY, MARKET_SYNC_SECRET; KEEP_PDF names a folder that keeps the documents,
// so a changed reader can be tried again without another download. Needs pdftotext and python3 with
// PyMuPDF (PYTHON names the interpreter).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type ReportFacts, type ReportPage, readReport } from "../supabase/functions/_shared/annual-report.ts";
import { hasFacts } from "../supabase/functions/_shared/annual-report-clean.ts";
import { bytesOf, MAX_BYTES, pdfText, postTo, reason, sleep } from "./lib/pdf-job.mts";

type Due = { symbol: string; fiscal_year: number; url: string; sales_cr: number | null };
type Pages = { pages: number; letters: number; found: { page: number; kinds: string[]; text: string }[] };
type Reading = ReportFacts & { symbol: string; fiscal_year: number; url: string };

const SYNC_URL = process.env.SYNC_URL ?? "https://api.sphpnp.com/functions/v1/sync-annual-reports";
const option = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1]; };
const LIMIT = Number(option("--limit") ?? 60);
const BUDGET_MS = Number(option("--minutes") ?? 60) * 60_000;
const dry = option("--dry");
const again = process.argv.includes("--again");
const keepPdf = process.env.KEEP_PDF;
const DELAY_MS = 3_000;
const READ_TIMEOUT_MS = 240_000;
const CRORE = 1e7;
/** Fewer letters a page than this and the report is pictures of pages: there is no text to read. */
const SCANNED = 200;
/** BSE turning us away this often in a row is an answer: stop, and leave the rest for another day. */
const REFUSALS = 3;
/** Trouble with the document itself, not the connection: noted as tried, so that it does not come back every night. */
const UNREADABLE = /^HTTP (?:404|410)|not a PDF|too large|ETIMEDOUT|Command failed/;
const NOTHING: ReportFacts = { foreign: null, regions: null, customers: null, research: null };
const PYTHON = process.env.PYTHON ?? "python3";
const PAGE_READER = join(dirname(fileURLToPath(import.meta.url)), "annual-report-pages.py");

async function pdfOf(report: Due, folder: string): Promise<string> {
  const held = keepPdf ? join(keepPdf, `${report.symbol}.pdf`) : null;
  if (held && existsSync(held)) return held;
  const bytes = await bytesOf(report.url, { Referer: "https://www.bseindia.com/" });
  if (bytes.length > MAX_BYTES) throw new Error("file too large");
  if (bytes.subarray(0, 1024).indexOf("%PDF") < 0) throw new Error("not a PDF");
  const pdf = join(folder, "report.pdf");
  writeFileSync(pdf, bytes);
  if (held) copyFileSync(pdf, held);
  return pdf;
}

function factsIn(pdf: string, folder: string, sales: number | null): ReportFacts & { scanned: boolean } {
  const out = join(folder, "pages.json");
  execFileSync(PYTHON, ["-I", PAGE_READER, pdf, out], { stdio: ["ignore", "ignore", "pipe"], timeout: READ_TIMEOUT_MS });
  const read = JSON.parse(readFileSync(out, "utf8")) as Pages;
  const others = [true, false].map((layout) => pdfText(pdf, join(folder, `text-${layout}.txt`), layout).split("\f"));
  const pages = read.found.map((p): ReportPage => ({ kinds: p.kinds, own: p.text, others: others.map((text) => text[p.page - 1] ?? "") }));
  return { ...readReport(pages, sales), scanned: read.letters < SCANNED * read.pages };
}

async function read(report: Due): Promise<Reading & { scanned: boolean }> {
  const folder = mkdtempSync(join(tmpdir(), "annual-report-"));
  try {
    const facts = factsIn(await pdfOf(report, folder), folder, report.sales_cr ? report.sales_cr * CRORE : null);
    return { symbol: report.symbol, fiscal_year: report.fiscal_year, url: report.url, ...facts };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const due = dry
  ? (JSON.parse(readFileSync(process.env.REPORT_LIST ?? "reports.json", "utf8")) as Due[])
  : (await postTo<{ reports: Due[] }>(SYNC_URL, { action: "due", limit: LIMIT, again })).reports;
console.log(`${due.length} reports to read`);
const started = Date.now();
const tally = { read: 0, foreign: 0, regions: 0, customers: 0, research: 0, nothing: 0, scanned: 0, failed: 0 };
const kept: Reading[] = [];
let refused = 0;
for (const report of due.slice(0, LIMIT)) {
  if (Date.now() - started > BUDGET_MS || refused >= REFUSALS) break;
  try {
    const { scanned, ...reading } = await read(report);
    refused = 0;
    tally.read += 1;
    for (const kind of ["foreign", "regions", "customers", "research"] as const) if (reading[kind]) tally[kind] += 1;
    if (scanned) tally.scanned += 1; else if (!hasFacts(reading)) tally.nothing += 1;
    console.log(`${report.symbol}: ${scanned ? "scanned pages, no text" : `${reading.foreign ? "foreign exchange, " : ""}${reading.regions?.rows.length ?? 0} regions, ${reading.customers ? `${reading.customers.count} large customers` : "customers not said"}${reading.research ? ", research" : ""}`}`);
    if (dry) { kept.push(reading); writeFileSync(dry, JSON.stringify(kept)); } else await postTo(SYNC_URL, { reports: [reading] });
  } catch (e) {
    tally.failed += 1;
    if (/^HTTP (?:403|429)/.test(reason(e))) refused += 1;
    console.log(`${report.symbol}: ${reason(e).slice(0, 200)}`);
    if (!dry && UNREADABLE.test(reason(e))) await postTo(SYNC_URL, { reports: [{ symbol: report.symbol, fiscal_year: report.fiscal_year, url: report.url, ...NOTHING }] }).catch((err) => console.log(`${report.symbol}: not noted, ${reason(err)}`));
  }
  await sleep(DELAY_MS);
}
if (refused >= REFUSALS) console.log("BSE refused three times in a row: stopped");
console.log(JSON.stringify(tally));
// Every one failing is a fault to look at; the odd bad document is not.
if (tally.failed > 2 && tally.read === 0) process.exit(1);
