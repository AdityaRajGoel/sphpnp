/**
 * What a foreign company is and who owns it, from Yahoo's quoteSummary modules.
 * Pure; sync-world does the network. Facts only: the source's written company
 * description is someone's text and is not stored, nor are ratings or targets.
 */
export const PROFILE_MODULES = "assetProfile,majorHoldersBreakdown,institutionOwnership,insiderTransactions,secFilings,calendarEvents";

export type Holder = { name: string; pct: number; as_of: string | null };
export type InsiderTrade = { date: string; name: string; role: string | null; kind: "bought" | "sold"; shares: number; value: number | null };
export type Filing = { date: string; type: string; title: string; url: string };
export type Profile = {
  industry: string | null;
  city: string | null;
  country: string | null;
  employees: number | null;
  website: string | null;
  /** Percent of the shares. */
  insiders: number | null;
  institutions: number | null;
  institution_count: number | null;
  holders: Holder[];
  insider_trades: InsiderTrade[];
  filings: Filing[];
  /** The newest dividend the company has set: the first day without it, and the day it is paid. Profiles read before 31 Dec 2026 lack it. */
  dividend?: { ex: string; paid: string | null } | null;
};

const HOLDERS = 10;
const TRADES = 12;
const FILINGS = 12;
/** A fund with less than this is not worth a row: outside the US the list is a handful of tiny US funds. */
const MIN_HOLDING_PCT = 0.25;
const TRADE_AGE_DAYS = 365;
/** British directors buy a dozen shares a month through a staff plan; that is no dealing worth a row. */
const MIN_TRADE_VALUE = 5000;
const DAY_MS = 86_400_000;

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null);
/** Yahoo sends a figure bare or as {raw, fmt}. */
const number = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : object(v).raw;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const day = (v: unknown): string | null => { const n = number(v); return n ? new Date(n * 1000).toISOString().slice(0, 10) : null; };
const percent = (v: unknown): number | null => { const n = number(v); return n === null || n < 0 || n > 1.5 ? null : Number((Math.min(n, 1) * 100).toFixed(2)); };

function secureUrl(v: unknown): string | null {
  try {
    const url = new URL(text(v) ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.href.replace(/^http:/, "https:").replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

/** "NEWSTEAD JENNIFER" as filed, "Newstead Jennifer" as read. Names already in mixed case are left alone. */
const readable = (name: string): string => (name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s'.-])\p{L}/gu, (c) => c.toUpperCase()) : name);

function trades(rows: Json[], now: number): InsiderTrade[] {
  return rows.flatMap((t): InsiderTrade[] => {
    const what = text(t.transactionText) ?? "";
    const kind = /^sale\b|^sold\b/i.test(what) ? "sold" : /^(?:purchase|bought)\b/i.test(what) ? "bought" : null;
    const date = day(t.startDate);
    const name = text(t.filerName);
    const shares = number(t.shares);
    // Grants, gifts and option exercises are pay, not a choice to buy or sell.
    const value = number(t.value);
    if (!kind || !date || !name || !shares || (value !== null && value < MIN_TRADE_VALUE) || now - Date.parse(date) > TRADE_AGE_DAYS * DAY_MS) return [];
    return [{ date, name: readable(name), role: text(t.filerRelation), kind, shares, value }];
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, TRADES);
}

/** The filing's folder at the SEC, from the accession number and company number at the end of Yahoo's own link. */
export function secFolder(url: unknown): string | null {
  const m = /\/(\d{10})-(\d{2})-(\d{6})_(\d{1,10})$/.exec(text(url) ?? "");
  return m ? `https://www.sec.gov/Archives/edgar/data/${Number(m[4])}/${m[1]}${m[2]}${m[3]}/` : null;
}
const REPORTS = /^(?:10-K|10-Q|8-K|20-F|6-K|40-F|DEF 14A|S-1|F-1|424B4)/;

/** Null when the answer says nothing about the company. */
export function parseProfile(json: unknown, now: number = Date.now()): Profile | null {
  const result = list(object(object(json).quoteSummary).result)[0];
  if (!result) return null;
  const about = object(result.assetProfile);
  const split = object(result.majorHoldersBreakdown);
  const holders = list(object(result.institutionOwnership).ownershipList).flatMap((h): Holder[] => {
    const name = text(h.organization);
    const pct = percent(h.pctHeld);
    return name && pct !== null && pct >= MIN_HOLDING_PCT ? [{ name, pct, as_of: day(h.reportDate) }] : [];
  }).sort((a, b) => b.pct - a.pct).slice(0, HOLDERS);
  const filings = list(object(result.secFilings).filings).flatMap((f): Filing[] => {
    const [date, type, title, url] = [text(f.date), text(f.type), text(f.title), secFolder(f.edgarUrl)];
    return date && type && title && url && REPORTS.test(type) ? [{ date, type, title, url }] : [];
  }).slice(0, FILINGS);
  const events = object(result.calendarEvents), ex = day(events.exDividendDate), paid = day(events.dividendDate);
  const profile: Profile = {
    industry: text(about.industry), city: text(about.city), country: text(about.country),
    employees: number(about.fullTimeEmployees), website: secureUrl(about.website),
    insiders: percent(split.insidersPercentHeld), institutions: percent(split.institutionsPercentHeld), institution_count: number(split.institutionsCount),
    holders, insider_trades: trades(list(object(result.insiderTransactions).transactions), now), filings,
    // A payment day before the ex-dividend day belongs to the dividend before.
    dividend: ex ? { ex, paid: paid && paid >= ex ? paid : null } : null,
  };
  return profile.industry || profile.country || profile.institutions !== null ? profile : null;
}
