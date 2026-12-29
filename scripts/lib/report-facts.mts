// What an annual report's PDF says, read three ways: by PyMuPDF (annual-report-pages.py, PYTHON names the
// interpreter) and twice by pdftotext. How the pages are read and checked: _shared/annual-report.ts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type ReportFacts, type ReportPage, readReport } from "../../supabase/functions/_shared/annual-report.ts";
import { pdfText } from "./pdf-job.mts";

type Pages = { pages: number; letters: number; found: { page: number; kinds: string[]; text: string }[] };
const PYTHON = process.env.PYTHON ?? "python3";
const PAGE_READER = join(dirname(fileURLToPath(import.meta.url)), "..", "annual-report-pages.py");
const READ_TIMEOUT_MS = 240_000;
/** Fewer letters a page than this and the report is pictures of pages: there is no text to read. */
const SCANNED = 200;

/** `sales`: the company's own, in rupees, to check a split by region against. */
export function factsIn(pdf: string, folder: string, sales: number | null): ReportFacts & { scanned: boolean } {
  const out = join(folder, "pages.json");
  execFileSync(PYTHON, ["-I", PAGE_READER, pdf, out], { stdio: ["ignore", "ignore", "pipe"], timeout: READ_TIMEOUT_MS });
  const read = JSON.parse(readFileSync(out, "utf8")) as Pages;
  const others = [true, false].map((layout) => pdfText(pdf, join(folder, `text-${layout}.txt`), layout).split("\f"));
  const pages = read.found.map((p): ReportPage => ({ kinds: p.kinds, own: p.text, others: others.map((text) => text[p.page - 1] ?? "") }));
  return { ...readReport(pages, sales), scanned: read.letters < SCANNED * read.pages };
}
