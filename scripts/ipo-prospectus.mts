// Reads the prospectus of each IPO for what it says about the company: registration number,
// auditors, board, the count of legal cases, what the money is for, the listed companies it
// compares itself with, its largest customers and suppliers, and its staff. Posts the figures,
// never the document, to sync-ipo-prospectus. Runs on a GitHub machine
// (.github/workflows/ipo-prospectus.yml), which has a PDF reader; the server has none.
//
// The documents are the exchanges' own copies: NSE's list of offer documents, or the BSE link
// the issue page gives. SEBI's site is left alone (its content needs written permission to reuse).
//
// Each document is read twice: as laid-out text (pdftotext) and as ruled tables turned to JSON
// (scripts/prospectus-tables.py). A document whose cover does not name the company is another
// company's: the exchanges and link lists now and then mix them up, so the next one is tried. A count of cases on which the two differ is not posted.
//
// Run: node --experimental-strip-types scripts/ipo-prospectus.mts [--limit 20] [--minutes 40] [--again] [--dry out.json]
//   --limit    how many documents to read, newest issues first (default 12)
//   --minutes  stop starting new ones after this long (default 40)
//   --again    also read documents that were read before
//   --dry    read the IPO list from IPO_LIST (a file) and write the figures to a file; posts nothing
// Env: SYNC_URL, SUPABASE_ANON_KEY, MARKET_SYNC_SECRET; KEEP_PDF and KEEP_TEXT name folders that keep
// what was read, so a changed reader can be tried again without another download. Needs pdftotext,
// unzip and python3 with PyMuPDF (PYTHON names the interpreter); without PyMuPDF only the text is read.
// MINERU_PYTHON, when set, names an interpreter that also has MinerU: it is tried on the pages of customers
// and suppliers that the first reader could not take apart (scripts/prospectus-mineru.py).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProspectus, type ProspectusFacts } from "../supabase/functions/_shared/prospectus.ts";
import { agreedBoard, agreedCases, type PageTable, parseTables } from "../supabase/functions/_shared/prospectus-cells.ts";
import { parseMoney } from "../supabase/functions/_shared/prospectus-money.ts";
import { parsePeers } from "../supabase/functions/_shared/prospectus-peers.ts";
import { parseStaff } from "../supabase/functions/_shared/prospectus-staff.ts";
import { parseTrade, type ProspectusTrade } from "../supabase/functions/_shared/prospectus-trade.ts";
import { documentsFor, isAbout, readableFrom, type IpoToRead, type OfferDocument, type ProspectusDocument } from "../supabase/functions/_shared/prospectus-documents.ts";
import { bytesOf, get, MAX_BYTES, pdfText, postTo, reason, sleep } from "./lib/pdf-job.mts";

const SYNC_URL = process.env.SYNC_URL ?? "https://api.sphpnp.com/functions/v1/sync-ipo-prospectus";
const option = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1]; };
const LIMIT = Number(option("--limit") ?? 12);
const dry = option("--dry");
const again = process.argv.includes("--again");
const keepText = process.env.KEEP_TEXT;
const keepPdf = process.env.KEEP_PDF;
const DELAY_MS = 2_000;
const BUDGET_MS = Number(option("--minutes") ?? 40) * 60_000;
const PYTHON = process.env.PYTHON ?? "python3";
const MINERU_PYTHON = process.env.MINERU_PYTHON;
const READ_TIMEOUT_MS = 180_000;
/** MinerU looks at each page as a picture, which takes a machine without a graphics card far longer. */
const MINERU_TIMEOUT_MS = 15 * 60_000;
const [TABLE_READER, MINERU_READER] = ["prospectus-tables.py", "prospectus-mineru.py"].map((name) => join(dirname(fileURLToPath(import.meta.url)), name));
const NSE = "https://www.nseindia.in";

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

const post = <T,>(body: unknown): Promise<T> => postTo<T>(SYNC_URL, body);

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

/** The tables wanted as JSON; none when the reader cannot open the file, which leaves the text to go by. */
function tablesOf(pdf: string, folder: string, python = PYTHON, reader = TABLE_READER, timeout = READ_TIMEOUT_MS): PageTable[] {
  const out = join(folder, "tables.json");
  try {
    execFileSync(python, ["-I", reader, pdf, out], { stdio: ["ignore", "ignore", "pipe"], timeout, maxBuffer: MAX_BYTES });
    return JSON.parse(readFileSync(out, "utf8")) as PageTable[];
  } catch (e) {
    console.log(`  tables not read: ${reason(e).split("\n").slice(-2).join(" ").slice(0, 160)}`);
    return [];
  }
}

/** Largest customers and suppliers; where the tables give none, from MinerU's reading of the same pages, if it is installed. */
function tradeOf(tables: PageTable[], pdf: string, folder: string, slug: string): ProspectusTrade {
  const read = parseTrade(tables, slug);
  if (!MINERU_PYTHON || (read.customers && read.suppliers)) return read;
  const started = Date.now();
  const second = parseTrade(tablesOf(pdf, folder, MINERU_PYTHON, MINERU_READER, MINERU_TIMEOUT_MS), slug);
  const added = (["customers", "suppliers"] as const).filter((kind) => !read[kind] && second[kind]);
  console.log(`  ${slug}: MinerU took ${Math.round((Date.now() - started) / 1000)} s and added ${added.join(" and ") || "nothing"}`);
  return { customers: read.customers ?? second.customers, suppliers: read.suppliers ?? second.suppliers };
}

/** What the two readings of one document say together. */
function together(laidOut: string, pdf: string, folder: string, slug: string): ProspectusFacts {
  const tables = tablesOf(pdf, folder);
  const text = parseProspectus(laidOut);
  const cells = parseTables(tables);
  const cases = agreedCases(cells.cases, text.cases);
  if (cells.cases.length && text.cases.length && !cases.length) console.log("  the two readings of the case table differ: left out");
  const directors = agreedBoard(cells.directors, text.directors, laidOut);
  if ((cells.directors.length || text.directors.length) && !directors.length) console.log("  the names on the board are not sure: left out");
  return { ...text, directors, cases, money: parseMoney(tables), peers: parsePeers(tables, laidOut, slug), trade: tradeOf(tables, pdf, folder, slug), staff: parseStaff(tables) };
}

const NOTHING: ProspectusFacts = parseProspectus("");
/** What a document says; null when it is another company's. */
async function read(slug: string, name: string, document: ProspectusDocument, file: string): Promise<ProspectusFacts | null> {
  const folder = mkdtempSync(join(tmpdir(), "prospectus-"));
  try {
    const kept = keepText ? join(keepText, `${file}.txt`) : null;
    if (kept && existsSync(kept)) return parseProspectus(readFileSync(kept, "utf8"));
    const held = keepPdf ? join(keepPdf, `${file}.pdf`) : null;
    const pdf = held && existsSync(held) ? held : await pdfOf(readableFrom(document.url), folder);
    if (held && pdf !== held) copyFileSync(pdf, held);
    const text = pdfText(pdf, join(folder, "document.txt"), true);
    if (kept) writeFileSync(kept, text);
    return isAbout(text, name) === false ? null : together(text, pdf, folder, slug);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
type Reading = ProspectusFacts & { slug: string; document: ProspectusDocument; tried: string; wrong: string[] };
/** An exchange can list a document it does not hold; the next one is then read instead. */
const isMissing = (e: unknown): boolean => reason(e) === "HTTP 404";
/** The first document that is this company's, and those before it that were not. */
async function readFirst({ slug, name, documents }: Queued): Promise<Reading> {
  const wrong: string[] = [], [first] = documents;
  let missing: unknown = null;
  for (const [i, document] of documents.entries()) {
    let facts: ProspectusFacts | null;
    try {
      facts = await read(slug, name, document, i === 0 ? slug : `${slug}-${i + 1}`);
    } catch (e) {
      if (!isMissing(e)) throw e;
      missing = e;
      console.log(`  ${slug}: ${document.url} is not there`);
      await sleep(DELAY_MS);
      continue;
    }
    // With an earlier document missing, only this one counts as tried: the earlier is asked for again next time.
    if (facts) return { ...facts, slug, document, tried: missing ? document.url : first.url, wrong };
    console.log(`  ${slug}: ${document.url} is another company's`);
    wrong.push(document.url);
    await sleep(DELAY_MS);
  }
  if (missing) throw missing;
  return { ...NOTHING, slug, document: first, tried: first.url, wrong };
}
type Queued = { slug: string; name: string; documents: ProspectusDocument[] };

const ipos = dry ? (JSON.parse(readFileSync(process.env.IPO_LIST ?? "ipos.json", "utf8")) as IpoToRead[]) : (await post<{ ipos: IpoToRead[] }>({ action: "due" })).ipos;
const offers = await nseDocuments();
console.log(`${ipos.length} IPOs, ${offers.length} documents on NSE's list`);
const queue = ipos.flatMap((ipo): Queued[] => { const documents = documentsFor(ipo, offers); return documents.length && (again || documents[0].url !== ipo.read_url) ? [{ slug: ipo.slug, name: ipo.name, documents }] : []; });
const readings: Reading[] = [];
const started = Date.now();
let failed = 0;
// One document at a time from each exchange.
const isBse = ({ documents }: Queued): boolean => documents[0].url.includes("bse");
const lanes = [queue.filter(isBse), queue.filter((q) => !isBse(q))];
await Promise.all(lanes.map(async (lane) => {
  for (const issue of lane) {
    const { slug } = issue;
    if (!dry && (readings.length >= LIMIT || Date.now() - started > BUDGET_MS)) return;
    try {
      const reading = await readFirst(issue);
      readings.push(reading);
      console.log(`${slug}: ${reading.document.kind} ${reading.cin ?? "no number"}, ${reading.auditors.length} auditors, ${reading.directors.length} directors, ${reading.cases.length} case rows, ${reading.peers.rows.length} compared, ${reading.trade.customers ? "customers" : "no customers"}, ${reading.trade.suppliers ? "suppliers" : "no suppliers"}, ${reading.staff?.total ?? "no"} staff`);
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
