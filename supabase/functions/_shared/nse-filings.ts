// NSE corporate-filing JSON read into rows for storage. Captured 2026-12-11
// (src/test/fixtures/nse-filings/):
//
//   /api/corporate-sast-reg29?index=equities[&from_date=DD-MM-YYYY&to_date=...]
//       { acqNameList, data: [...] } - SEBI takeover Reg 29 disclosures, one row
//       per acquirer. Share counts are shares, "tot*" fields are % of paid-up capital.
//   /api/corporate-credit-rating?index=equities
//       [...] - one row per rated instrument (ISIN). `Symbol` is "NOTLISTED" for
//       almost every row, even for listed issuers, so the stock is found by ISIN or name.
//   /api/corporate-announcements?index=equities[&from_date=...&to_date=...]
//       [...] - the same filings as the RSS feed, but with the NSE symbol.
//
// Pure: no fetch, no Deno APIs. sync-market-data does the I/O.

import { isoDate, num } from "./market-files.ts";
import { ipoMatchKey } from "./ipo-parse.ts";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim();
  return s && s !== "-" ? s : null;
};
const rows = (json: unknown): Record<string, unknown>[] => (Array.isArray(json) ? json.filter(isRecord) : []);

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** "10-Dec-2026 19:27" or "11-DEC-2026 18:32:03" (IST wall clock) -> "2026-12-10T19:27:00+05:30". */
export function istTimestamp(v: unknown): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:[ ,]+(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(str(v) ?? "");
  const month = m && MONTHS[m[2].toLowerCase()];
  if (!m || !month) return null;
  return `${m[3]}-${month}-${m[1].padStart(2, "0")}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}+05:30`;
}

// ---------------------------------------------------------------------------
// SAST Regulation 29: substantial acquisitions and sales
// ---------------------------------------------------------------------------

export type SastDisclosure = {
  application_no: string;
  acquirer_name: string;
  symbol: string;
  company: string | null;
  side: "acquisition" | "sale" | "both" | "other";
  reg_type: string | null;
  security_type: string | null;
  mode: string | null;
  shares_acquired: number | null;
  shares_sold: number | null;
  shares_after: number | null;
  pct_acquired: number | null;
  pct_sold: number | null;
  pct_after: number | null;
  promoter: boolean;
  txn_from: string | null;
  txn_to: string | null;
  disclosed_at: string | null;
  attachment_url: string | null;
};

const SIDES: Record<string, SastDisclosure["side"]> = { acquisition: "acquisition", sale: "sale", both: "both" };

/** "23-NOV-2026 to 25-NOV-2026" -> both dates; one date -> the same twice. */
function txnRange(v: unknown): [string | null, string | null] {
  const [from, to] = (str(v) ?? "").split(/\s+to\s+/i);
  const a = isoDate(from);
  return [a, isoDate(to) ?? a];
}

/** Rows of /api/corporate-sast-reg29, newest first by NSE; one per (filing, acquirer). */
export function parseSast(json: unknown): SastDisclosure[] {
  const seen = new Map<string, SastDisclosure>();
  for (const r of rows(isRecord(json) ? json.data : null)) {
    const application_no = str(r.application_no);
    const acquirer_name = str(r.acquirerName);
    const symbol = str(r.symbol);
    if (!application_no || !acquirer_name || !symbol) continue;
    const [txn_from, txn_to] = txnRange(r.acquirerDate);
    seen.set(`${application_no}|${acquirer_name}`, {
      application_no, acquirer_name, symbol,
      company: str(r.company),
      side: SIDES[(str(r.acqSaleType) ?? "").toLowerCase()] ?? "other",
      reg_type: str(r.regType),
      security_type: str(r.acqType),
      mode: str(r.acquisitionMode),
      shares_acquired: num(r.noOfShareAcq),
      shares_sold: num(r.noOfShareSale),
      shares_after: num(r.noOfShareAft),
      pct_acquired: num(r.totAcqShare),
      pct_sold: num(r.totSaleShare),
      pct_after: num(r.totAftShare),
      promoter: str(r.promoterType)?.toUpperCase() === "Y",
      txn_from, txn_to,
      disclosed_at: istTimestamp(r.timestamp ?? r.sysTime),
      attachment_url: str(r.attachement),
    });
  }
  return [...seen.values()];
}

// ---------------------------------------------------------------------------
// Credit ratings
// ---------------------------------------------------------------------------

export type CreditRating = {
  app_id: string;
  isin: string;
  /** The listed company's NSE symbol when it can be told; null for unlisted issuers and trusts. */
  symbol: string | null;
  company: string;
  agency: string | null;
  rating: string;
  outlook: string | null;
  /** assigned | reaffirmed | withdrawn | revised | other, from the filer's own wording. */
  action: string;
  rating_date: string | null;
  prev_rating: string | null;
  prev_agency: string | null;
  prev_outlook: string | null;
  broadcast_at: string | null;
  xbrl_url: string | null;
};

export type SymbolLookup = (company: string, isin: string) => string | null;

/** Resolves a rating to a stock by the issuer's own equity ISIN, else by exact company name. No prefix guesses: a bond issuer's subsidiary must not land on its parent's page. */
export function ratingSymbolLookup(securities: { symbol: string; name: string; isin: string | null }[]): SymbolLookup {
  const byIsin = new Map(securities.filter((s) => s.isin).map((s) => [s.isin as string, s.symbol]));
  const byName = new Map<string, string | null>();
  for (const s of securities) {
    const key = ipoMatchKey(s.name);
    // Two securities sharing a name key is ambiguous: resolve neither.
    if (key) byName.set(key, byName.has(key) ? null : s.symbol);
  }
  return (company, isin) => byIsin.get(isin) ?? byName.get(ipoMatchKey(company)) ?? null;
}

const title = (v: string | null): string | null => {
  if (!v || /^(na|n\/a)$/i.test(v)) return null;
  return /^[A-Za-z ]+$/.test(v) ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : v;
};

const ACTIONS: [RegExp, string][] = [
  [/withdraw/i, "withdrawn"], [/reaffirm|affirm/i, "reaffirmed"], [/assign|^new$/i, "assigned"],
  [/upgrad|downgrad|revis/i, "revised"],
];

function ratingAction(r: Record<string, unknown>): string {
  const wording = [str(r.SpecifyOthRatingActn), str(r.RatingAction)].filter((v): v is string => !!v).join(" ");
  return ACTIONS.find(([re]) => re.test(wording))?.[1] ?? "other";
}

/** Rows of /api/corporate-credit-rating, one per (filing, ISIN). */
export function parseCreditRatings(json: unknown, lookup: SymbolLookup = () => null): CreditRating[] {
  const seen = new Map<string, CreditRating>();
  for (const r of rows(json)) {
    const app_id = str(r.AppID);
    const isin = str(r.ISIN) ?? str(r.ISIN_ER);
    const company = str(r.CompanyName);
    const rating = str(r.CreditRating);
    if (!app_id || !isin || !company || !rating) continue;
    const listed = str(r.Symbol);
    const given = listed && !/^(notlisted|0)$/i.test(listed) ? listed : null;
    seen.set(`${app_id}|${isin}`, {
      app_id, isin, company, rating,
      symbol: given ?? lookup(company, isin),
      agency: str(r.NameOfCRAgency),
      outlook: title(str(r.Outlook)),
      action: ratingAction(r),
      rating_date: isoDate(r.DateofCR),
      prev_rating: str(r.CreditRatingEarlier),
      prev_agency: str(r.NameOfCRAgencyEarlier),
      prev_outlook: title(str(r.OutlookEarlier)),
      broadcast_at: istTimestamp(r.BroadcastDateTime),
      xbrl_url: str(r.XbrlFileName),
    });
  }
  return [...seen.values()];
}

// ---------------------------------------------------------------------------
// Announcements with their symbol
// ---------------------------------------------------------------------------

export type SymbolAnnouncement = {
  attachment_url: string;
  symbol: string;
  company: string;
  subject: string | null;
  detail: string | null;
  published_at: string | null;
};

/** The RSS feed's attachment host. The JSON API serves the same files from nseindia.in. */
const canonicalAttachment = (url: string) => url.replace("://nsearchives.nseindia.in/", "://nsearchives.nseindia.com/");

const MONTH_DAY_TIME = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/;

/**
 * Same instant convention as nse-announcements.ts parseNseDateTime (the feed's wall clock
 * labelled UTC), so a row first written by the RSS sync and later enriched with its symbol
 * keeps one published_at instead of flipping between two on every run.
 */
function feedInstant(v: unknown): string | null {
  const m = MONTH_DAY_TIME.exec(str(v) ?? "");
  const month = m && MONTHS[m[2].toLowerCase()];
  return m && month ? `${m[3]}-${month}-${m[1].padStart(2, "0")}T${m[4]}:${m[5]}:${m[6]}.000Z` : null;
}

/** Rows of /api/corporate-announcements; filings without an attachment have no key and are skipped. */
export function parseAnnouncementsJson(json: unknown): SymbolAnnouncement[] {
  const seen = new Map<string, SymbolAnnouncement>();
  for (const r of rows(json)) {
    const file = str(r.attchmntFile);
    const symbol = str(r.symbol);
    const company = str(r.sm_name);
    if (!file || !/^https:\/\//.test(file) || !symbol || !company) continue;
    const attachment_url = canonicalAttachment(file);
    seen.set(attachment_url, {
      attachment_url, symbol, company,
      subject: str(r.desc),
      detail: str(r.attchmntText),
      published_at: feedInstant(r.an_dt),
    });
  }
  return [...seen.values()];
}
