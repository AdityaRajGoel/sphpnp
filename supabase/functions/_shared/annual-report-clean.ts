/** What the report reader sends, checked field by field before it is stored: the function takes nothing on trust. */
import type { Foreign, LargeCustomers, Regions, ReportFacts, Years } from "./annual-report.ts";

export type AnnualReport = ReportFacts & { symbol: string; fiscal_year: number; url: string };

const SYMBOL = /^[A-Z0-9&_-]{1,30}$/;
const REPORT_URL = /^https:\/\/www\.bseindia\.com\/[\w./%-]+\.pdf$/i;
/** A lakh crore times a hundred: more rupees than any company here turns over. */
const MOST_RUPEES = 1e14;
const MAX_REGIONS = 26;
const MAX_NAME = 60;
const MAX_SAID = 330;
const MAX_CUSTOMERS = 10;

const object = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const rupees = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MOST_RUPEES ? Math.round(v) : null);
const words = (v: unknown, most: number): string | null => {
  const text = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  return text && text.length <= most && !/[<>]/.test(text) ? text : null;
};

function years(v: unknown): Years | null {
  if (!Array.isArray(v)) return null;
  const now = rupees(v[0]);
  return now === null ? null : [now, rupees(v[1])];
}

function foreign(v: unknown): Foreign | null {
  const f = object(v);
  const found = f ? { earned: years(f.earned), spent: years(f.spent) } : null;
  return found && (found.earned || found.spent) ? found : null;
}

function regions(v: unknown): Regions | null {
  const r = object(v);
  const total = years(r?.total);
  if (!r || !total || !Array.isArray(r.rows) || r.rows.length < 2 || r.rows.length > MAX_REGIONS) return null;
  const rows = r.rows.map((row) => { const o = object(row); return { name: words(o?.name, MAX_NAME), now: rupees(o?.now), before: rupees(o?.before) }; });
  if (rows.some((row) => row.name === null || row.now === null)) return null;
  const sum = rows.reduce((n, row) => n + row.now!, 0);
  return Math.abs(sum - total[0]) <= 0.005 * total[0] ? { rows: rows.map((row) => ({ name: row.name!, now: row.now!, before: row.before })), total } : null;
}

function customers(v: unknown): LargeCustomers | null {
  const c = object(v);
  const said = words(c?.said, MAX_SAID);
  return c && (said || c.said === null) && typeof c.count === "number" && Number.isInteger(c.count) && c.count >= 0 && c.count <= MAX_CUSTOMERS ? { count: c.count, said } : null;
}

/** What a report says, each field checked. */
export function cleanFacts(input: unknown): ReportFacts {
  const r = object(input) ?? {};
  return { foreign: foreign(r.foreign), regions: regions(r.regions), customers: customers(r.customers), research: years(r.research) };
}

const isYear = (year: unknown): year is number => typeof year === "number" && Number.isInteger(year) && year >= 2015 && year <= 2100;

/** An unlisted company's report, read from its own site: a web address over https, and no account or port in it. */
export function cleanUnlistedReport(input: unknown): (ReportFacts & { slug: string; fiscal_year: number; url: string }) | null {
  const r = object(input);
  if (!r || typeof r.slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(r.slug) || !isYear(r.fiscal_year)) return null;
  if (typeof r.url !== "string" || r.url.length > 500 || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[^\s<>"']+$/i.test(r.url)) return null;
  return { slug: r.slug, fiscal_year: r.fiscal_year, url: r.url, ...cleanFacts(r) };
}

/** One report's facts, or null when it does not say which company, year and document it is about. */
export function cleanReport(input: unknown): AnnualReport | null {
  const r = object(input);
  if (!r || typeof r.symbol !== "string" || !SYMBOL.test(r.symbol) || typeof r.url !== "string" || !REPORT_URL.test(r.url)) return null;
  if (!isYear(r.fiscal_year)) return null;
  return { symbol: r.symbol, fiscal_year: r.fiscal_year, url: r.url, ...cleanFacts(r) };
}

export const hasFacts = (r: ReportFacts): boolean => Boolean(r.foreign || r.regions || r.customers || r.research);
