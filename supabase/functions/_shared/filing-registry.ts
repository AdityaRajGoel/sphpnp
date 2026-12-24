/** NSE's whole-market lists of integrated filings and sustainability reports, as queue rows. Pure: no I/O. */
import { nseDate, nseTimestamp } from "./nse-disclosures.ts";

export type FilingKind = "financials" | "governance" | "sustainability";
export type ListedFiling = {
  xbrl_url: string;
  symbol: string;
  kind: FilingKind;
  basis: "consolidated" | "standalone" | null;
  period_end: string;
  filed_at: string;
};

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
// Only NSE's archive is ever fetched, whatever a list says.
const documentUrl = (value: unknown): string | null => {
  const url = text(value);
  return /^https:\/\/nsearchives\.nseindia\.(in|com)\/[\w./%-]+\.xml$/i.test(url) ? url : null;
};
const rowsOf = (payload: unknown): Record<string, unknown>[] => {
  const data = Array.isArray(payload) ? payload : (payload as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data as Record<string, unknown>[] : [];
};

/** One page of integrated-filing-results, with the number of rows in the whole window. */
export function parseFilingPage(payload: unknown): { filings: ListedFiling[]; rows: number; total: number } {
  const rows = rowsOf(payload);
  const filings = rows.flatMap((r): ListedFiling[] => {
    const type = text(r.type);
    const kind = /governance/i.test(type) ? "governance" : /financials/i.test(type) ? "financials" : null;
    const url = documentUrl(r.xbrl);
    const symbol = text(r.symbol).toUpperCase();
    const periodEnd = nseDate(r.qe_Date);
    // A revision has no broadcast date, only the date it was revised.
    const filedAt = nseTimestamp(r.revised_Date) ?? nseTimestamp(r.broadcast_Date) ?? nseTimestamp(r.creation_Date);
    if (!kind || !url || !symbol || !periodEnd || !filedAt) return [];
    const basis = kind === "governance" ? null : /^consolidated/i.test(text(r.consolidated)) ? "consolidated" : "standalone";
    return [{ xbrl_url: url, symbol, kind, basis, period_end: periodEnd, filed_at: filedAt }];
  });
  return { filings, rows: rows.length, total: Number((payload as { totalCount?: unknown } | null)?.totalCount) || rows.length };
}

/** The sustainability-report list: one row per company and year, for the whole market. */
export function parseSustainabilityList(payload: unknown): ListedFiling[] {
  return rowsOf(payload).flatMap((r): ListedFiling[] => {
    const url = documentUrl(r.xbrlFile);
    const symbol = text(r.symbol).toUpperCase();
    const year = Number(r.fyTo);
    const filedAt = nseTimestamp(r.revisionDate) ?? nseTimestamp(r.submissionDate);
    if (!url || !symbol || !Number.isInteger(year) || year < 2020 || !filedAt) return [];
    return [{ xbrl_url: url, symbol, kind: "sustainability", basis: null, period_end: `${year}-03-31`, filed_at: filedAt }];
  });
}
