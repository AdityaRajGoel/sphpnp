/**
 * India's official economic figures in detail, from the statistics ministry's API
 * (api.mospi.gov.in): GDP by quarter, consumer and wholesale prices by item, factory output by
 * industry and the monthly labour force survey. scripts/india-economy.mts collects the rows, these
 * functions turn them into one report a page, and sync-economy stores them in `market_reports`.
 * A set of rows with a part missing throws: the last good report stays.
 */

import type { AccountsReport } from "./government-accounts.ts";

export type Row = Record<string, unknown>;
/** Percent a year earlier unless said otherwise; sizes in rupees crore. Dates are the first day of the month or quarter. */
export interface GrowthReport {
  period: string;
  quarters: { period: string; real: number | null; nominal: number | null; size: number }[];
  industries: { name: string; size: number; share: number; now: number; before: number | null; yearAgo: number | null }[];
  spending: { key: SpendingKey; size: number; share: number; now: number | null; before: number | null }[];
  years: { year: string; real: number; nominal: number; estimate: string }[];
}
export type SpendingKey = "households" | "investment" | "government" | "exports" | "imports";
type ItemChange = { name: string; change: number };
export interface PricesReport {
  period: string;
  headline: { all: number; before: number; rural: number; urban: number };
  divisions: { name: string; now: number; before: number | null }[];
  rises: ItemChange[];
  falls: ItemChange[];
  states: { name: string; now: number; before: number | null }[];
  wholesale: { period: string; all: number; groups: { name: string; parent: string | null; change: number }[]; rises: ItemChange[]; falls: ItemChange[] };
}
type Output = { name: string; now: number; before: number | null; index: number };
export interface IndustryReport {
  period: string;
  general: Output;
  sectors: Output[];
  uses: Output[];
  industries: Output[];
  history: { period: string; general: number; mining: number | null; manufacturing: number | null; power: number | null }[];
}
export interface JobsReport {
  period: string;
  unemployment: { period: string; all: number; rural: number; urban: number; men: number; women: number; young: number }[];
  /** Share of people aged 15 and over who work or look for work. */
  taking: { period: string; all: number; men: number; women: number }[];
  states: { quarter: string; before: string | null; rows: { name: string; now: number; before: number | null }[] };
}
export interface IndiaReports { "india-growth": GrowthReport; "india-prices": PricesReport; "india-industry": IndustryReport; "india-jobs": JobsReport; "india-accounts": AccountsReport }

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const text = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const number = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};
const round = (value: number, digits = 2): number => Number(value.toFixed(digits));
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`not found: ${what}`);
  return value;
}
const atLeast = <T>(rows: T[], count: number, what: string): T[] => {
  if (rows.length < count) throw new Error(`${what}: ${rows.length} rows, expected ${count} or more`);
  return rows;
};
/** "November" of 2026 -> "2026-11-01". */
export function monthDate(year: unknown, month: unknown): string | null {
  const [y, m] = [number(year), MONTHS.indexOf(text(month))];
  return y && m >= 0 ? `${y}-${String(m + 1).padStart(2, "0")}-01` : null;
}
/** Quarter "Q2" of the financial year "2026-27" -> "2026-07-01"; "Q4" is in the next calendar year. */
export function quarterDate(year: unknown, quarter: unknown): string | null {
  const [y, q] = [/^(\d{4})-\d{2}$/.exec(text(year))?.[1], /^Q([1-4])$/.exec(text(quarter))?.[1]];
  if (!y || !q) return null;
  return q === "4" ? `${Number(y) + 1}-01-01` : `${y}-${String(Number(q) * 3 + 1).padStart(2, "0")}-01`;
}
const monthsBack = (period: string, months: number): string => { const d = new Date(`${period}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - months); return d.toISOString().slice(0, 10); };
/** "Manufacture Of Textiles" -> "Textiles", in sentence case; short words in capitals (ATF, LPG) stay. */
export function plainName(name: unknown): string {
  const words = text(name).replace(/^\W+/, "").replace(/^manufacture of (?=\w)/i, "").replace(/;\s*manufacture of .*$/i, "").replace(/, except .*$/i, "").replace(/ n\.?e\.?c\.?$/i, "")
    .replace(/\s*&\s*/g, " and ").replace(/\/\s+/g, " and ").replace(/[A-Za-z]+/g, (w) => (w === w.toUpperCase() && w.length <= 4 ? w : w.toLowerCase()));
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---------------------------------------------------------------------------
// Growth
// ---------------------------------------------------------------------------

const TOTAL_GVA = /^total gross value added$/i;
/** Real figures are at constant prices, nominal ones at the prices of the day. */
const nasRows = (rows: Row[]) => rows.flatMap((r) => {
  const [period, real, nominal] = [quarterDate(r.year, r.quarter), number(r.constant_price), number(r.current_price)];
  return period && real !== null && nominal !== null ? [{ period, real, nominal, industry: text(r.industry) }] : [];
});
type Nas = ReturnType<typeof nasRows>;
const at = (rows: Nas, period: string, industry = "") => rows.find((r) => r.period === period && r.industry === industry);

export function growthReport(raw: { gdp: Row[]; gdpGrowth: Row[]; gva: Row[]; gvaGrowth: Row[]; years: Row[]; spending: Record<SpendingKey, Row[]> }): GrowthReport {
  const [gdp, growth, gva, gvaGrowth] = [raw.gdp, raw.gdpGrowth, raw.gva, raw.gvaGrowth].map(nasRows);
  const quarters = atLeast(gdp, 8, "GDP quarters").map((q) => { const g = at(growth, q.period); return { period: q.period, real: g?.real ?? null, nominal: g?.nominal ?? null, size: q.nominal }; })
    .sort((a, b) => a.period.localeCompare(b.period));
  const latest = quarters[quarters.length - 1];
  need(latest.real, "growth of the newest quarter");
  const [before, yearAgo] = [monthsBack(latest.period, 3), monthsBack(latest.period, 12)];
  const total = need(gva.find((r) => r.period === latest.period && TOTAL_GVA.test(r.industry)), "total value added").nominal;
  const industries = atLeast(gva.filter((r) => r.period === latest.period && r.industry && !TOTAL_GVA.test(r.industry)), 8, "industries").map((r) => ({
    name: plainName(r.industry), size: r.nominal, share: round((r.nominal / total) * 100, 1), now: need(at(gvaGrowth, latest.period, r.industry), `growth of ${r.industry}`).real,
    before: at(gvaGrowth, before, r.industry)?.real ?? null, yearAgo: at(gvaGrowth, yearAgo, r.industry)?.real ?? null,
  })).sort((a, b) => b.size - a.size);
  const spending = (Object.keys(raw.spending) as SpendingKey[]).map((key) => {
    const rows = nasRows(raw.spending[key]);
    const now = need(at(rows, latest.period), `spending: ${key}`);
    const change = (period: string) => { const [a, b] = [at(rows, period), at(rows, monthsBack(period, 12))]; return a && b ? round((a.real / b.real - 1) * 100, 1) : null; };
    return { key, size: now.nominal, share: round((now.nominal / latest.size) * 100, 1), now: change(latest.period), before: change(before) };
  });
  const years = raw.years.flatMap((r) => { const [real, nominal] = [number(r.constant_price), number(r.current_price)]; return real !== null && nominal !== null && /^\d{4}-\d{2}$/.test(text(r.year)) ? [{ year: text(r.year), real, nominal, estimate: plainName(r.revision) }] : []; })
    .sort((a, b) => b.year.localeCompare(a.year)).filter((y, i, all) => i === 0 || all[i - 1].year !== y.year);
  return { period: latest.period, quarters, industries, spending, years };
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

const HEADLINE = /^CPI \(General\)$/;
const WHOLESALE = /^wholesale price index$/i;
/** Food articles and food products added together: both are in the list already. */
const FOOD_AGAIN = /^food index$/i;
const LISTED = 15;
const cpiMonth = (rows: Row[]) => rows.map((r) => ({ period: monthDate(r.year, r.month), state: text(r.state).replace(/\bAnd\b/g, "and"), sector: text(r.sector), division: text(r.division), group: text(r.group), item: text(r.item), inflation: number(r.inflation) }));
/** The largest rises and falls. A name that stands twice (rural and urban codes, or two groups) is kept once. */
function extremes(items: ItemChange[]): { rises: ItemChange[]; falls: ItemChange[] } {
  const once = [...new Map(items.map((i) => [i.name, i])).values()].sort((a, b) => b.change - a.change);
  return { rises: once.filter((i) => i.change > 0).slice(0, LISTED), falls: once.filter((i) => i.change < 0).slice(-LISTED).reverse() };
}
const wpiKey = (r: Row) => [r.major_group, r.group, r.sub_group, r.sub_sub_group, r.item].map(text).join("|");

export function pricesReport(raw: { cpi: Row[]; cpiBefore: Row[]; areas: Row[]; states: Row[]; statesBefore: Row[]; wpi: Row[]; wpiYearAgo: Row[] }): PricesReport {
  const cpi = cpiMonth(raw.cpi);
  const headline = need(cpi.find((r) => HEADLINE.test(r.division) && r.inflation !== null), "retail inflation");
  const period = need(headline.period, "month of the retail prices");
  const before = cpiMonth(raw.cpiBefore);
  const areas = cpiMonth(raw.areas).filter((r) => HEADLINE.test(r.division) && r.state === "All India");
  const area = (sector: string) => need(areas.find((r) => r.sector === sector)?.inflation, `${sector} inflation`);
  const divisions = atLeast(cpi.flatMap((r) => (!HEADLINE.test(r.division) && !r.group && !r.item && r.inflation !== null ? [{ name: r.division, now: r.inflation, before: before.find((b) => b.division === r.division && !b.group && !b.item)?.inflation ?? null }] : [])), 10, "kinds of spending")
    .sort((a, b) => b.now - a.now);
  const items = atLeast(cpi.flatMap((r) => (r.item && r.inflation !== null ? [{ name: r.item, change: r.inflation }] : [])), 200, "consumer items");
  const statesBefore = cpiMonth(raw.statesBefore);
  const states = atLeast(cpiMonth(raw.states).flatMap((r) => (r.state !== "All India" && HEADLINE.test(r.division) && r.inflation !== null ? [{ name: r.state, now: r.inflation, before: statesBefore.find((b) => b.state === r.state && HEADLINE.test(b.division))?.inflation ?? null }] : [])), 25, "states")
    .sort((a, b) => b.now - a.now);
  return {
    period, headline: { all: headline.inflation!, before: need(before.find((r) => HEADLINE.test(r.division))?.inflation, "inflation the month before"), rural: area("Rural"), urban: area("Urban") },
    divisions, ...extremes(items), states, wholesale: wholesale(raw.wpi, raw.wpiYearAgo),
  };
}

/** The ministry gives only index levels for wholesale prices, so each change is worked out from the same month a year before. */
function wholesale(now: Row[], yearAgo: Row[]): PricesReport["wholesale"] {
  const then = new Map(yearAgo.map((r) => [wpiKey(r), number(r.index_value)]));
  const rows = now.flatMap((r) => {
    const [level, old] = [number(r.index_value), then.get(wpiKey(r))];
    return level && old ? [{ major: text(r.major_group), group: text(r.group), sub: text(r.sub_group) || text(r.sub_sub_group), item: text(r.item), change: round((level / old - 1) * 100) }] : [];
  });
  const all = need(rows.find((r) => WHOLESALE.test(r.major)), "wholesale inflation");
  const groups = atLeast(rows.filter((r) => !WHOLESALE.test(r.major) && !FOOD_AGAIN.test(r.major) && !r.sub && !r.item), 10, "wholesale groups");
  return {
    period: need(monthDate(now[0]?.year, now[0]?.month), "month of the wholesale prices"), all: all.change,
    groups: groups.map((r) => ({ name: plainName(r.group || r.major), parent: r.group ? plainName(r.major) : null, change: r.change })),
    ...extremes(atLeast(rows.filter((r) => r.item), 300, "wholesale items").map((r) => ({ name: plainName(r.item), change: r.change }))),
  };
}

// ---------------------------------------------------------------------------
// Industry
// ---------------------------------------------------------------------------

export function industryReport(rows: Row[]): IndustryReport {
  const all = rows.flatMap((r) => { const [period, now, index] = [monthDate(r.year, r.month), number(r.growth_rate), number(r.index)]; return period && now !== null && index !== null ? [{ period, now, index, type: text(r.type), category: text(r.category), sub: text(r.sub_category) }] : []; });
  const general = all.filter((r) => r.type === "General").sort((a, b) => a.period.localeCompare(b.period));
  const period = need(general.at(-1)?.period, "industrial output");
  const last = monthsBack(period, 1);
  type Found = (typeof all)[number];
  const line = (r: Found, name: string): Output => ({ name, now: r.now, index: r.index, before: all.find((b) => b.period === last && b.type === r.type && b.category === r.category && b.sub === r.sub)?.now ?? null });
  const pick = (test: (r: Found) => boolean, name: (r: Found) => string) => all.filter((r) => r.period === period && test(r)).map((r) => line(r, name(r)));
  const sector = (month: string, start: string) => all.find((r) => r.period === month && r.type === "Sectoral" && !r.sub && r.category.startsWith(start))?.now ?? null;
  return {
    period, general: line(general[general.length - 1], "All industry"),
    sectors: atLeast(pick((r) => r.type === "Sectoral" && !r.sub, (r) => plainName(r.category)), 3, "sectors"),
    uses: atLeast(pick((r) => /^use-based/i.test(r.type), (r) => plainName(r.category)), 5, "kinds of goods"),
    industries: atLeast(pick((r) => r.type === "Sectoral" && r.category === "Manufacturing" && !!r.sub, (r) => plainName(r.sub)), 15, "manufacturing industries").sort((a, b) => b.now - a.now),
    history: general.map((g) => ({ period: g.period, general: g.now, mining: sector(g.period, "Mining"), manufacturing: sector(g.period, "Manufacturing"), power: sector(g.period, "Electricity") })),
  };
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

const [ADULT, YOUNG, BOTH] = ["15 years and above", "15-29 years", "rural + urban"];
const QUARTER_START: Record<string, string> = { "Jan-Mar": "01", "Apr-Jun": "04", "Jul-Sep": "07", "Oct-Dec": "10" };

export function jobsReport(raw: { unemployment: Row[]; taking: Row[]; states: Row[] }): JobsReport {
  const table = (rows: Row[]) => {
    const values = new Map<string, number>();
    for (const r of rows) { const [period, value] = [monthDate(r.year, r.month), number(r.value)]; if (period && value !== null && text(r.state) === "All India") values.set([period, text(r.AgeGroup), text(r.gender), text(r.sector)].join("|"), value); }
    const months = [...new Set([...values.keys()].map((k) => k.slice(0, 10)))].sort();
    return { months, get: (period: string, age: string, gender: string, sector: string) => values.get([period, age, gender, sector].join("|")) ?? null };
  };
  const [out, taking] = [table(raw.unemployment), table(raw.taking)];
  const unemployment = atLeast(out.months.flatMap((period) => {
    const row = { all: out.get(period, ADULT, "person", BOTH), rural: out.get(period, ADULT, "person", "rural"), urban: out.get(period, ADULT, "person", "urban"), men: out.get(period, ADULT, "male", BOTH), women: out.get(period, ADULT, "female", BOTH), young: out.get(period, YOUNG, "person", BOTH) };
    return Object.values(row).every((v) => v !== null) ? [{ period, ...row } as JobsReport["unemployment"][number]] : [];
  }), 6, "months of unemployment");
  const share = taking.months.flatMap((period) => { const [all, men, women] = ["person", "male", "female"].map((g) => taking.get(period, ADULT, g, BOTH)); return all !== null && men !== null && women !== null ? [{ period, all, men, women }] : []; });
  const quarters = raw.states.flatMap((r) => { const [month, value] = [QUARTER_START[text(r.quarter)], number(r.value)]; return month && value !== null && text(r.state) !== "All India" ? [{ quarter: `${text(r.year)}-${month}-01`, name: text(r.state).replace(/\bAnd\b/g, "and"), value }] : []; });
  const [quarter, before] = [...new Set(quarters.map((q) => q.quarter))].sort().reverse();
  return {
    period: unemployment[unemployment.length - 1].period, unemployment, taking: atLeast(share, 6, "months of participation"),
    states: {
      quarter: need(quarter, "states' unemployment"), before: before ?? null,
      rows: atLeast(quarters.filter((q) => q.quarter === quarter).map((q) => ({ name: q.name, now: q.value, before: quarters.find((b) => b.quarter === before && b.name === q.name)?.value ?? null })), 15, "states").sort((a, b) => b.now - a.now),
    },
  };
}

// ---------------------------------------------------------------------------
// Storing
// ---------------------------------------------------------------------------

const KEYS: Record<keyof IndiaReports, string[]> = {
  "india-growth": ["quarters", "industries", "spending"], "india-prices": ["divisions", "rises", "states"], "india-industry": ["sectors", "uses", "industries", "history"], "india-jobs": ["unemployment", "taking"], "india-accounts": ["budget", "months", "taxes"],
};
/** A posted report as a `market_reports` row, or null when it is not one of ours or has an empty part. */
export function reportRow(key: unknown, data: unknown): { key: string; data: unknown; source: string; as_of: string } | null {
  const parts = typeof key === "string" && Object.hasOwn(KEYS, key) ? KEYS[key as keyof IndiaReports] : null;
  if (!parts || typeof data !== "object" || data === null) return null;
  const report = data as Record<string, unknown>;
  const period = text(report.period);
  if (!/^\d{4}-\d{2}-01$/.test(period) || !parts.every((p) => Array.isArray(report[p]) && (report[p] as unknown[]).length > 0)) return null;
  return { key: key as string, data, source: key === "india-accounts" ? "cga" : "mospi", as_of: period };
}
