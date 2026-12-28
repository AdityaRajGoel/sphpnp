// Reads the prospectus of each IPO for what it says about the company: registration number,
// auditors, board, the count of legal cases, what the money is for, and the listed companies it
// compares itself with. Posts the figures, never the document, to
// sync-ipo-prospectus. Runs on a GitHub machine (.github/workflows/ipo-prospectus.yml), which
// has a PDF reader; the server has none.
//
// The documents are the exchanges' own copies: NSE's list of offer documents, or the BSE link
// the issue page gives. SEBI's site is left alone (its content needs written permission to reuse).
//
// Each document is read twice: as laid-out text (pdftotext) and as ruled tables turned to JSON
// (scripts/prospectus-tables.py). A count of cases on which the two differ is not posted.
//
// Run: node --experimental-strip-types scripts/ipo-prospectus.mts [--limit 20] [--minutes 40] [--again] [--dry out.json]
//   --limit    how many documents to read, newest issues first (default 12)
//   --minutes  stop starting new ones after this long (default 40)
//   --again    also read documents that were read before
//   --dry    read the IPO list from IPO_LIST (a file) and write the figures to a file; posts nothing
// Env: SYNC_URL, SUPABASE_ANON_KEY, MARKET_SYNC_SECRET; KEEP_PDF and KEEP_TEXT name folders that keep
// what was read, so a changed reader can be tried again without another download. Needs pdftotext,
// unzip and python3 with PyMuPDF (PYTHON names the interpreter); without PyMuPDF only the text is read.
import { execFileSync } from "node:child_process";
import { get as httpsGet } from "node:https";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProspectus, type ProspectusFacts } from "../supabase/functions/_shared/prospectus.ts";
import { agreedBoard, agreedCases, type PageTable, parseTables } from "../supabase/functions/_shared/prospectus-cells.ts";
import { parseMoney } from "../supabase/functions/_shared/prospectus-money.ts";
import { parsePeers } from "../supabase/functions/_shared/prospectus-peers.ts";
import { documentFor, type IpoToRead, type OfferDocument, type ProspectusDocument } from "../supabase/functions/_shared/prospectus-documents.ts";

const SYNC_URL = process.env.SYNC_URL ?? "https://api.sphpnp.com/functions/v1/sync-ipo-prospectus";
const option = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1]; };
const LIMIT = Number(option("--limit") ?? 12);
const dry = option("--dry");
const again = process.argv.includes("--again");
const keepText = process.env.KEEP_TEXT;
const keepPdf = process.env.KEEP_PDF;
const FETCH_TIMEOUT_MS = 90_000;
const DELAY_MS = 2_000;
const MAX_BYTES = 80e6;
const BUDGET_MS = Number(option("--minutes") ?? 40) * 60_000;
const PYTHON = process.env.PYTHON ?? "python3";
const TABLE_READER = join(dirname(fileURLToPath(import.meta.url)), "prospectus-tables.py");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const NSE = "https://www.nseindia.in";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function get(url: string, headers: Record<string, string>): Promise<Response> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9", ...headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/** The same request without Node's strict check of the answer's headers: BSE's zip files come with a stray space after one. */
function lenientBytes(url: string, headers: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = httpsGet(url, { headers: { "User-Agent": USER_AGENT, ...headers }, insecureHTTPParser: true, timeout: FETCH_TIMEOUT_MS }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`HTTP ${res.statusCode}`)); return; }
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (part: Buffer) => { size += part.length; if (size > MAX_BYTES) request.destroy(new Error("file too large")); else parts.push(part); });
      res.on("end", () => resolve(Buffer.concat(parts)));
      res.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("timed out")));
    request.on("error", reject);
  });
}

async function bytesOf(url: string, headers: Record<string, string>): Promise<Buffer> {
  try {
    return Buffer.from(await (await get(url, headers)).arrayBuffer());
  } catch (e) {
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : "";
    if (!/HTTP\/1\.1 protocol/.test(cause)) throw e;
    return lenientBytes(url, headers);
  }
}

async function nseDocuments(): Promise<OfferDocument[]> {
  const home = await get(`${NSE}/companies-listing/corporate-filings-offer-documents`, { Accept: "text/html" });
  const cookie = home.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const lists: OfferDocument[][] = [];
  for (const index of ["equities", "sme"]) {
    await sleep(DELAY_MS);
    const body = (await (await get(`${NSE}/api/corporates/offerdocs?index=${index}`, { cookie, Accept: "application/json", Referer: `${NSE}/` })).json()) as OfferDocument[] | { data?: OfferDocument[] };
    lists.push(Array.isArray(body) ? body : body.data ?? []);
  }
  return lists.flat();
}

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch(SYNC_URL, {
    method: "POST", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, "x-sync-secret": process.env.MARKET_SYNC_SECRET ?? "" },
  });
  if (!res.ok) throw new Error(`sync-ipo-prospectus: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** The prospectus in a zip: exchanges pack it with a general information document and newspaper ads. */
const prospectusIn = (names: string[]): string | undefined => {
  const other = /(?<![a-z])GID(?![a-z])|general.?info|abridged|express|advert|corrigend|addend|\bform\b/i;
  const pdfs = names.filter((n) => /\.pdf$/i.test(n) && !other.test(basename(n)));
  return pdfs.find((n) => /RHP|prospectus|\bDP\b|_DP_/i.test(basename(n))) ?? (pdfs.length === 1 ? pdfs[0] : undefined);
};

/** The prospectus out of a zip, or out of a zip packed inside it. */
function unzipped(zip: string, folder: string, depth = 0): Buffer {
  const names = execFileSync("unzip", ["-Z1", zip]).toString().split("\n").map((n) => n.trim()).filter(Boolean);
  const extract = (name: string) => execFileSync("unzip", ["-p", zip, name], { maxBuffer: MAX_BYTES * 2 });
  const pdf = prospectusIn(names);
  if (pdf) return extract(pdf);
  const inner = depth === 0 ? names.find((n) => /RHP|prospectus/i.test(basename(n)) && /\.zip$/i.test(n)) : undefined;
  if (!inner) throw new Error("no prospectus in the zip");
  const path = join(folder, "inner.zip");
  writeFileSync(path, extract(inner));
  return unzipped(path, folder, depth + 1);
}

/** The PDF itself, on disk: downloaded, and taken out of its zip when it comes in one. */
async function pdfOf(url: string, folder: string): Promise<string> {
  const referer = url.includes("bse") ? "https://www.bseindia.com/" : `${NSE}/`;
  const bytes = await bytesOf(url, { Referer: referer });
  if (bytes.length > MAX_BYTES) throw new Error("file too large");
  const pdf = join(folder, "document.pdf");
  if (bytes.subarray(0, 2).toString("latin1") === "PK") {
    const zip = join(folder, "document.zip");
    writeFileSync(zip, bytes);
    writeFileSync(pdf, unzipped(zip, folder));
  } else if (bytes.subarray(0, 4).toString("latin1") === "%PDF") writeFileSync(pdf, bytes);
  else throw new Error("not a PDF");
  return pdf;
}

function textOf(pdf: string, folder: string): string {
  const text = join(folder, "document.txt");
  execFileSync("pdftotext", ["-layout", pdf, text], { stdio: "ignore", timeout: 120_000 });
  return readFileSync(text, "utf8");
}

/** The board, case, money and peer tables as JSON; none when the reader cannot open the file, which leaves the text to go by. */
function tablesOf(pdf: string, folder: string): PageTable[] {
  const out = join(folder, "tables.json");
  try {
    execFileSync(PYTHON, ["-I", TABLE_READER, pdf, out], { stdio: ["ignore", "ignore", "pipe"], timeout: 180_000 });
    return JSON.parse(readFileSync(out, "utf8")) as PageTable[];
  } catch (e) {
    console.log(`  tables not read: ${reason(e).split("\n").slice(-2).join(" ").slice(0, 160)}`);
    return [];
  }
}

/** What the two readings of one document say together. */
function together(laidOut: string, tables: PageTable[], slug: string): ProspectusFacts {
  const text = parseProspectus(laidOut);
  const cells = parseTables(tables);
  const cases = agreedCases(cells.cases, text.cases);
  if (cells.cases.length && text.cases.length && !cases.length) console.log("  the two readings of the case table differ: left out");
  const directors = agreedBoard(cells.directors, text.directors, laidOut);
  if ((cells.directors.length || text.directors.length) && !directors.length) console.log("  the names on the board are not sure: left out");
  return { ...text, directors, cases, money: parseMoney(tables), peers: parsePeers(tables, laidOut, slug) };
}

async function read(slug: string, document: ProspectusDocument) {
  const folder = mkdtempSync(join(tmpdir(), "prospectus-"));
  try {
    const kept = keepText ? join(keepText, `${slug}.txt`) : null;
    if (kept && existsSync(kept)) return { slug, document, ...parseProspectus(readFileSync(kept, "utf8")) };
    const held = keepPdf ? join(keepPdf, `${slug}.pdf`) : null;
    const pdf = held && existsSync(held) ? held : await pdfOf(document.url, folder);
    if (held && pdf !== held) copyFileSync(pdf, held);
    const text = textOf(pdf, folder);
    if (kept) writeFileSync(kept, text);
    return { slug, document, ...together(text, tablesOf(pdf, folder), slug) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
type Reading = Awaited<ReturnType<typeof read>>;

const ipos = dry ? (JSON.parse(readFileSync(process.env.IPO_LIST ?? "ipos.json", "utf8")) as IpoToRead[]) : (await post<{ ipos: IpoToRead[] }>({ action: "due" })).ipos;
const offers = await nseDocuments();
console.log(`${ipos.length} IPOs, ${offers.length} documents on NSE's list`);
const queue = ipos.flatMap((ipo) => { const document = documentFor(ipo, offers); return document && (again || document.url !== ipo.read_url) ? [{ slug: ipo.slug, document }] : []; });
const readings: Reading[] = [];
const started = Date.now();
let failed = 0;
// One document at a time from each exchange.
const lanes = [queue.filter((q) => q.document.url.includes("bse")), queue.filter((q) => !q.document.url.includes("bse"))];
await Promise.all(lanes.map(async (lane) => {
  for (const { slug, document } of lane) {
    if (!dry && (readings.length >= LIMIT || Date.now() - started > BUDGET_MS)) return;
    try {
      const reading = await read(slug, document);
      readings.push(reading);
      console.log(`${slug}: ${document.kind} ${reading.cin ?? "no number"}, ${reading.auditors.length} auditors, ${reading.directors.length} directors, ${reading.cases.length} case rows, ${reading.peers.rows.length} compared`);
      if (dry) writeFileSync(dry, JSON.stringify(readings));
      else await post({ readings: [reading] });
    } catch (e) {
      failed += 1;
      console.log(`${slug}: ${reason(e)}`);
    }
    await sleep(DELAY_MS);
  }
}));
console.log(`${readings.length} read, ${failed} failed, ${queue.length} waiting at the start`);
if (queue.length && readings.length === 0) process.exit(1);
