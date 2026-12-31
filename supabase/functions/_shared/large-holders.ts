// NSE's Regulation 29 disclosures (SEBI takeover rules) read into large_holder_changes rows.
//   /api/corporate-sast-reg29?index=equities&from_date=DD-MM-YYYY&to_date=DD-MM-YYYY
//   -> { acqNameList, data: [...] }. "tot*" figures are percent of the company's capital.
// Private people are never stored by name. Pure: sync-market-data does the I/O.

import { isoDate, num } from "./market-files.ts";
import { istTimestamp } from "./nse-filings.ts";
import { classifyHolder, type HolderKind } from "./large-holder-names.ts";

export type HolderSide = "bought" | "sold" | "both" | "other";

export type LargeHolderChange = {
  application_no: string;
  symbol: string;
  company: string;
  holder: string | null;
  holder_kind: HolderKind;
  promoter: boolean | null;
  side: HolderSide;
  mode: string | null;
  shares: number | null;
  pct: number | null;
  shares_after: number | null;
  pct_after: number | null;
  from_date: string | null;
  to_date: string | null;
  filed_at: string;
  regulation: string | null;
  document_url: string | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => {
  const s = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
  return s && s !== "-" && s.toLowerCase() !== "none" ? s : null;
};
const count = (v: unknown): number | null => {
  const n = num(text(v));
  return n !== null && n >= 0 ? n : null;
};
/** NSE has rows such as 413.13% of a company; a figure that cannot be is left out. */
const percent = (v: unknown): number | null => {
  const n = count(v);
  return n !== null && n <= 100 ? n : null;
};

function sideOf(r: Record<string, unknown>): HolderSide {
  const filed = text(r.acqSaleType)?.toLowerCase();
  if (filed === "acquisition") return "bought";
  if (filed === "sale") return "sold";
  if (filed !== "both") return "other";
  // Many "Both" rows carry one side's figures only: that is the side that moved.
  const got = count(r.noOfShareAcq) ?? percent(r.totAcqShare);
  const gave = count(r.noOfShareSale) ?? percent(r.totSaleShare);
  if (got !== null && gave === null) return "bought";
  return gave !== null && got === null ? "sold" : "both";
}

/**
 * The exchange names a file after the company's symbol, or keeps the uploader's words, which can
 * be a person's (or a relative's) name. For an unnamed holder only plainly neutral names are linked.
 */
function safeUrl(v: unknown, symbol: string, holder: string, named: boolean): string | null {
  const url = text(v);
  if (!url || !/^https:\/\/nsearchives\.nseindia\.(in|com)\//.test(url)) return null;
  if (named) return url;
  const file = url.slice(url.lastIndexOf("/") + 1).toLowerCase();
  const neutral = file.startsWith(symbol.toLowerCase().slice(0, 4)) || /^_?(sast|dis|reg|intimation|form|annex|nse|letter|scan|doc|\d)/.test(file);
  return neutral && !holder.toLowerCase().split(/[^a-z]+/).some((w) => w.length >= 4 && file.includes(w)) ? url : null;
}

/** One row, or null when it lacks who, what company, which filing or when. */
export function parseLargeHolderRow(r: unknown): LargeHolderChange | null {
  if (!isRecord(r)) return null;
  const application_no = text(r.application_no);
  const symbol = text(r.symbol);
  const company = text(r.company);
  const filer = text(r.acquirerName);
  const filed_at = istTimestamp(r.timestamp ?? r.sysTime);
  if (!application_no || !/^\d+$/.test(application_no) || !symbol || !company || !filer || !filed_at) return null;
  const { kind, name } = classifyHolder(filer);
  const side = sideOf(r);
  const moved = side === "bought" ? [r.noOfShareAcq, r.totAcqShare] : side === "sold" ? [r.noOfShareSale, r.totSaleShare] : [null, null];
  // A purchase cannot leave the buyer with nothing: that zero is a blank.
  const after = <T>(n: T | null) => (side === "bought" && n === 0 ? null : n);
  const [from, to] = (text(r.acquirerDate) ?? "").split(/\s+to\s+/i);
  const from_date = isoDate(from);
  const flag = text(r.promoterType)?.toUpperCase();
  return {
    application_no, symbol, company, holder: name, holder_kind: kind,
    promoter: flag === "Y" ? true : flag === "N" ? false : null,
    side, mode: text(r.acquisitionMode),
    shares: count(moved[0]), pct: percent(moved[1]),
    shares_after: after(count(r.noOfShareAft)), pct_after: after(percent(r.totAftShare)),
    from_date, to_date: isoDate(to) ?? from_date,
    filed_at, regulation: text(r.regType),
    document_url: safeUrl(r.attachement, symbol, filer, name !== null),
  };
}

/**
 * The rows of one answer. Throws on an answer that is not a list or has nothing
 * usable: an empty week of these filings means the read failed, not that nobody filed.
 */
export function parseLargeHolders(json: unknown): { rows: LargeHolderChange[]; skipped: number } {
  const data = isRecord(json) ? json.data : null;
  if (!Array.isArray(data) || data.length === 0) throw new Error("large holders: NSE answered with no rows");
  const parsed = data.map(parseLargeHolderRow);
  const good = parsed.filter((r): r is LargeHolderChange => r !== null);
  if (good.length === 0) throw new Error(`large holders: none of ${data.length} rows could be read`);
  return { rows: [...new Map(good.map((r) => [r.application_no, r])).values()], skipped: parsed.length - good.length };
}

const DAY_MS = 86_400_000;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Seven-day windows from `since` to `today`, oldest first. NSE has sent the
 * function its bot page for longer windows (12 Dec 2026), and every window is a
 * full week so that an empty answer is always a fault.
 */
export function weekWindows(since: string, today: string): [string, string][] {
  const out: [string, string][] = [];
  for (let from = since; shift(from, 6) < today; from = shift(from, 7)) out.push([from, shift(from, 6)]);
  return [...out, [shift(today, -6), today]];
}
