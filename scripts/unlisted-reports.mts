// Reads the newest annual report that each unlisted company publishes on its own investor page, for what
// it says about business abroad, large customers and research. Posts the figures and the report's address,
// never the document, to sync-unlisted-registers. Runs monthly on a GitHub machine
// (.github/workflows/unlisted-reports.yml), which has a PDF reader; the server has none.
//
// One page and at most one document a company, and only where the site's robots file allows it.
//
// Run: node --experimental-strip-types scripts/unlisted-reports.mts [--again] [--dry out.json]
//   --again  also read reports that were read before
//   --dry    take the list from REPORT_PAGES (a file of [{ slug, page, read_url }]) and write what was read to a file; posts nothing
// Env: SYNC_URL, SUPABASE_ANON_KEY, MARKET_SYNC_SECRET. Needs pdftotext and python3 with PyMuPDF (PYTHON names the interpreter).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ReportFacts } from "../supabase/functions/_shared/annual-report.ts";
import { mayRead } from "../supabase/functions/_shared/robots.ts";
import { latestAnnualReport, type PublishedReport } from "../supabase/functions/_shared/unlisted-reports.ts";
import { bytesOf, get, MAX_BYTES, postTo, reason, sleep } from "./lib/pdf-job.mts";
import { factsIn } from "./lib/report-facts.mts";

type Page = { slug: string; page: string; read_url: string | null };
type Reading = ReportFacts & PublishedReport & { slug: string };

const SYNC_URL = process.env.SYNC_URL ?? "https://api.sphpnp.com/functions/v1/sync-unlisted-registers";
const at = process.argv.indexOf("--dry");
const dry = at < 0 ? undefined : process.argv[at + 1];
const again = process.argv.includes("--again");
const DELAY_MS = 1_000;
const HTML = { Accept: "text/html,*/*" };

/** The newest report on the page; null when it has none or the site does not want to be read. */
async function reportOn({ slug, page }: Page): Promise<PublishedReport | null> {
  const robotsOf = (url: string): Promise<string> => get(new URL("/robots.txt", url).href, HTML).then((r) => r.text()).catch(() => "");
  const robots = await robotsOf(page);
  if (!mayRead(robots, page)) { console.log(`${slug}: its robots file asks not to be read`); return null; }
  const answer = await get(page, HTML);
  const report = latestAnnualReport(await answer.text(), answer.url || page, new Date().toISOString().slice(0, 10));
  if (!report) { console.log(`${slug}: no annual report on the page`); return null; }
  const elsewhere = new URL(report.url).host !== new URL(page).host;
  return mayRead(elsewhere ? await robotsOf(report.url) : robots, report.url) ? report : null;
}

async function factsOf(report: PublishedReport, page: string): Promise<ReportFacts> {
  const folder = mkdtempSync(join(tmpdir(), "unlisted-report-"));
  try {
    const bytes = await bytesOf(report.url, { Referer: page });
    if (bytes.length > MAX_BYTES) throw new Error("file too large");
    if (bytes.subarray(0, 1024).indexOf("%PDF") < 0) throw new Error("not a PDF");
    const pdf = join(folder, "report.pdf");
    writeFileSync(pdf, bytes);
    const { scanned, ...facts } = factsIn(pdf, folder, null);
    if (scanned) console.log("  scanned pages: only its address is kept");
    return facts;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const pages = dry ? (JSON.parse(readFileSync(process.env.REPORT_PAGES ?? "pages.json", "utf8")) as Page[]) : (await postTo<{ pages: Page[] }>(SYNC_URL, { dataset: "report-pages" })).pages;
console.log(`${pages.length} investor pages`);
const read: Reading[] = [];
let found = 0, failed = 0;
for (const company of pages) {
  try {
    const report = await reportOn(company);
    if (report) found += 1;
    if (report && (again || report.url !== company.read_url)) {
      const reading: Reading = { slug: company.slug, ...report, ...(await factsOf(report, company.page)) };
      console.log(`${company.slug}: FY${report.fiscal_year}, ${(["foreign", "regions", "customers", "research"] as const).filter((k) => reading[k]).join(", ") || "no figures"}`);
      if (!dry) await postTo(SYNC_URL, { dataset: "annual-report", report: reading });
      read.push(reading);
      if (dry) writeFileSync(dry, JSON.stringify(read));
    }
  } catch (e) {
    failed += 1;
    console.log(`${company.slug}: ${reason(e).slice(0, 200)}`);
  }
  await sleep(DELAY_MS);
}
console.log(`${found} publish a report, ${read.length} read, ${failed} failed`);
// A site that is down is no fault of ours; every one failing is.
if (pages.length > 0 && failed === pages.length) process.exit(1);
