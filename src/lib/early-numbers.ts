/**
 * What a regulator or industry body has already published about a company while its quarterly
 * results are still to come: insurers' premium, banks' cards, fund houses' assets, vehicles
 * registered. The figures are shown as published, set beside a year earlier; nothing here is
 * a forecast of results.
 */
import { supabase } from "@/integrations/supabase/client";
import { decodeEntities } from "@/lib/ipo";
import { quarterlyPerformance, shortCrore } from "@/lib/stock-charts";
import type { StatementGrid, StatementKind } from "@/lib/statements";
import { allPages } from "../../supabase/functions/_shared/paging";
import { INDUSTRY, type Indicator, type Metric } from "../../supabase/functions/_shared/company-indicators";

export type { Indicator, Metric };

/** How a figure adds up over a quarter: months are summed, a year-to-date running total is split into months first, a month-end count takes the latest month, and a quarterly average is already whole. */
type Basis = "month" | "year-to-date" | "month-end" | "quarter";
type MetricInfo = { label: string; unit: "crore" | "count"; basis: Basis; explains: string };

export const METRICS: Record<Metric, MetricInfo> = {
  life_premium: { label: "New business premium", unit: "crore", basis: "month", explains: "Premium on newly sold policies, before any renewal premium." },
  life_policies: { label: "Policies sold", unit: "count", basis: "month", explains: "New policies and group schemes issued." },
  general_premium: { label: "Gross premium", unit: "crore", basis: "year-to-date", explains: "Premium on every policy sold in India, before reinsurance." },
  general_motor: { label: "Motor premium", unit: "crore", basis: "year-to-date", explains: "Gross premium on vehicle insurance." },
  general_health: { label: "Health premium", unit: "crore", basis: "year-to-date", explains: "Gross premium on health insurance." },
  card_spend: { label: "Credit card spending", unit: "crore", basis: "month", explains: "What customers paid for with the issuer's credit cards, in shops and online." },
  cards: { label: "Credit cards in use", unit: "count", basis: "month-end", explains: "Credit cards outstanding at the end of the month." },
  aum: { label: "Average assets managed", unit: "crore", basis: "quarter", explains: "Average assets of the fund house's schemes over the quarter, leaving out money its funds hold in other Indian funds." },
  vehicles_car: { label: "Cars registered", unit: "count", basis: "month", explains: "New cars, vans and SUVs registered to buyers in India." },
  vehicles_two: { label: "Two-wheelers registered", unit: "count", basis: "month", explains: "New motorcycles, scooters and mopeds registered to buyers in India." },
  vehicles_cv: { label: "Trucks and buses registered", unit: "count", basis: "month", explains: "New goods vehicles and buses registered to buyers in India." },
  vehicles_three: { label: "Three-wheelers registered", unit: "count", basis: "month", explains: "New passenger and goods three-wheelers registered to buyers in India." },
  vehicles_tractor: { label: "Tractors registered", unit: "count", basis: "month", explains: "New tractors registered to buyers in India." },
};

export type SectorId = "life" | "general" | "cards" | "funds" | "cars" | "two-wheelers" | "trucks" | "three-wheelers" | "tractors";
export type Sector = {
  id: SectorId; title: string; metrics: Metric[]; companies: [symbol: string, name: string][];
  /** What the figure does and does not say about the results that follow. */
  means: string;
  source: { name: string; url: string };
  timing: string;
  /** Companies whose whole business the figure covers, so it can be set beside reported sales. */
  whole: string[];
};

const LIFE_COMPANIES: Sector["companies"] = [
  ["LICI", "LIC of India"], ["SBILIFE", "SBI Life"], ["HDFCLIFE", "HDFC Life"], ["ICICILIFE", "ICICI Life"], ["MFSL", "Max Financial (Axis Max Life)"], ["CANHLIFE", "Canara HSBC Life"],
];
const GENERAL_COMPANIES: Sector["companies"] = [
  ["NIACL", "New India Assurance"], ["ICICIGI", "ICICI Lombard"], ["STARHEALTH", "Star Health"], ["GODIGIT", "Go Digit"], ["NIVABUPA", "Niva Bupa"],
];
const FUND_COMPANIES: Sector["companies"] = [
  ["ICICIAMC", "ICICI Prudential AMC"], ["HDFCAMC", "HDFC AMC"], ["NAM-INDIA", "Nippon Life India AMC"], ["ABSLAMC", "Aditya Birla Sun Life AMC"], ["UTIAMC", "UTI AMC"], ["CRAMC", "Canara Robeco AMC"],
];

/** One table for each kind of vehicle; a maker of several kinds is in several tables. */
const vehicles = (id: SectorId, title: string, metric: Metric, companies: Sector["companies"]): Sector => ({
  id, title, metrics: [metric], companies,
  means: "These are vehicles buyers registered. Companies report sales to dealers and count exports, so the two can differ, most of all around a festival. Telangana is missing from some of the truck, three-wheeler and tractor figures.",
  source: { name: "Federation of Automobile Dealers Associations", url: "https://www.fada.in/press-release-list.php" },
  timing: "Each month's figures come out in the first week of the next month.", whole: [],
});

export const SECTORS: Sector[] = [
  {
    id: "life", title: "Life insurers", metrics: ["life_premium", "life_policies"], companies: LIFE_COMPANIES,
    means: "New business premium counts only policies sold in the period. Reported income also includes renewal premium and investment returns, so the two can move differently.",
    source: { name: "Life Insurance Council", url: "https://www.lifeinscouncil.org/industry%20information/NewBusinessPerformance" },
    timing: "Each month's figures come out in the second week of the next month.", whole: LIFE_COMPANIES.map(([s]) => s),
  },
  {
    id: "general", title: "General and health insurers", metrics: ["general_premium", "general_motor", "general_health"], companies: GENERAL_COMPANIES,
    means: "Gross premium is counted when a policy is sold. Reported income spreads it over the policy's life, takes off reinsurance and adds investment returns.",
    source: { name: "General Insurance Council", url: "https://www.gicouncil.in/statistics/industry-statistics/segment-wise-report/" },
    timing: "Each month's figures come out in the following month, marked provisional.", whole: GENERAL_COMPANIES.map(([s]) => s),
  },
  {
    id: "cards", title: "Credit card issuers", metrics: ["card_spend", "cards"],
    companies: [
      ["HDFCBANK", "HDFC Bank"], ["SBICARD", "SBI Card"], ["ICICIBANK", "ICICI Bank"], ["AXISBANK", "Axis Bank"], ["KOTAKBANK", "Kotak Mahindra Bank"], ["IDFCFIRSTB", "IDFC First Bank"],
      ["INDUSINDBK", "IndusInd Bank"], ["RBLBANK", "RBL Bank"], ["YESBANK", "Yes Bank"], ["BANKBARODA", "Bank of Baroda"], ["FEDERALBNK", "Federal Bank"], ["AUBANK", "AU Small Finance Bank"],
    ],
    means: "Spending brings a card issuer fees. Interest on unpaid balances and losses on bad ones are not in these figures, and for a bank, cards are one business among many.",
    source: { name: "Reserve Bank of India", url: "https://www.rbi.org.in/Scripts/ATMView.aspx" },
    timing: "Each month's figures come out about two months later.", whole: ["SBICARD"],
  },
  {
    id: "funds", title: "Mutual fund houses", metrics: ["aum"], companies: FUND_COMPANIES,
    means: "A fund house charges its fee on the assets it manages, so average assets are the base its fee income comes from. The fee rate and the mix of funds also change.",
    source: { name: "Association of Mutual Funds in India", url: "https://www.amfiindia.com/aum-data/average-aum" },
    timing: "Each quarter's averages come out in the first days of the next quarter.", whole: FUND_COMPANIES.map(([s]) => s),
  },
  vehicles("cars", "Carmakers", "vehicles_car", [["MARUTI", "Maruti Suzuki"], ["TMPV", "Tata Motors Passenger Vehicles"], ["M&M", "Mahindra & Mahindra"], ["HYUNDAI", "Hyundai Motor India"], ["FORCEMOT", "Force Motors"]]),
  vehicles("two-wheelers", "Two-wheeler makers", "vehicles_two", [
    ["HEROMOTOCO", "Hero MotoCorp"], ["TVSMOTOR", "TVS Motor"], ["BAJAJ-AUTO", "Bajaj Auto"], ["EICHERMOT", "Eicher Motors (Royal Enfield)"], ["ATHERENERG", "Ather Energy"],
    ["OLAELEC", "Ola Electric"], ["GREAVESCOT", "Greaves Cotton (Ampere)"],
  ]),
  vehicles("trucks", "Truck and bus makers", "vehicles_cv", [
    ["TMCV", "Tata Motors"], ["M&M", "Mahindra & Mahindra"], ["ASHOKLEY", "Ashok Leyland"], ["EICHERMOT", "Eicher Motors (VE Commercial Vehicles)"], ["MARUTI", "Maruti Suzuki"],
    ["FORCEMOT", "Force Motors"], ["SMLMAH", "SML Mahindra"],
  ]),
  vehicles("three-wheelers", "Three-wheeler makers", "vehicles_three", [["BAJAJ-AUTO", "Bajaj Auto"], ["M&M", "Mahindra & Mahindra"], ["TVSMOTOR", "TVS Motor"], ["ATULAUTO", "Atul Auto"]]),
  vehicles("tractors", "Tractor makers", "vehicles_tractor", [["M&M", "Mahindra & Mahindra"], ["ESCORTS", "Escorts Kubota"]]),
];

/** The company's own sector, with the figures of every table it is in: Mahindra makes cars, trucks, three-wheelers and tractors. */
export function sectorOf(symbol: string): Sector | undefined {
  const own = SECTORS.filter((s) => s.companies.some(([c]) => c === symbol));
  return own[0] && { ...own[0], metrics: own.flatMap((s) => s.metrics) };
}

// --- months and quarters -------------------------------------------------------------------

const monthShift = (period: string, by: number): string => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10);
};
const monthNumber = (period: string): number => Number(period.slice(5, 7));
/** First day of the quarter's last month: 1 December for October to December. */
export const quarterOf = (period: string): string => monthShift(period, (3 - (monthNumber(period) % 3)) % 3);
// Written out, because browsers disagree on "Sep" and "Sept".
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (period: string, style: "long" | "short"): string => style === "short" ? MONTHS_SHORT[monthNumber(period) - 1]
  : new Date(`${period}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
export const monthLabel = (period: string): string => `${monthName(period, "short")} ${period.slice(0, 4)}`;

/** "October and November 2026", or "October to December 2026" once the quarter is whole. */
export function monthsLabel(months: string[], style: "long" | "short" = "long"): string {
  const names = months.map((m) => monthName(m, style));
  const year = months[months.length - 1]?.slice(0, 4) ?? "";
  return names.length > 2 ? `${names[0]} to ${names[names.length - 1]} ${year}` : `${names.join(" and ")} ${year}`;
}

export type MonthFigure = { period: string; value: number; yearAgo: number | null };
export type QuarterFigure = MonthFigure & { months: string[]; growth: number | null; complete: boolean };

/** Each month's own figure. A year-to-date total loses the months before it, except in April, when the year starts; without the month before, that month is left out. */
export function monthFigures({ metric, points }: Pick<Indicator, "metric" | "points">): MonthFigure[] {
  const at = new Map(points.map((p) => [p[0], p]));
  const months = METRICS[metric].basis !== "year-to-date"
    ? points.map(([period, value, yearAgo]) => ({ period, value, yearAgo }))
    : points.flatMap(([period, value, yearAgo]) => {
        if (monthNumber(period) === 4) return [{ period, value, yearAgo }];
        const before = at.get(monthShift(period, -1));
        if (!before) return [];
        return [{ period, value: value - before[1], yearAgo: yearAgo === null || before[2] === null ? null : yearAgo - before[2] }];
      });
  const own = new Map<string, number>(months.map((m) => [m.period, m.value]));
  return months.map((m) => ({ ...m, yearAgo: m.yearAgo ?? own.get(monthShift(m.period, -12)) ?? null }));
}

const total = (values: (number | null)[]): number | null => values.reduce<number | null>((sum, v) => (sum === null || v === null ? null : sum + v), 0);
export const growthOf = (value: number, before: number | null): number | null => (before !== null && before > 0 ? (value / before - 1) * 100 : null);

/** Quarters newest first. A quarter counts from its first month without a gap, so it is always compared with the same months a year earlier. */
export function quarterFigures(indicator: Pick<Indicator, "metric" | "points">): QuarterFigure[] {
  const { basis } = METRICS[indicator.metric];
  const byQuarter = new Map<string, MonthFigure[]>();
  for (const m of monthFigures(indicator)) byQuarter.set(quarterOf(m.period), [...(byQuarter.get(quarterOf(m.period)) ?? []), m]);
  return [...byQuarter].sort(([a], [b]) => b.localeCompare(a)).flatMap(([period, months]) => {
    const last = months[months.length - 1];
    if (basis === "quarter") return [{ ...last, period, months: [-2, -1, 0].map((by) => monthShift(period, by)), growth: growthOf(last.value, last.yearAgo), complete: true }];
    if (!months.every((m, i) => m.period === monthShift(period, i - 2))) return [];
    const value = basis === "month-end" ? last.value : total(months.map((m) => m.value)) ?? 0;
    const yearAgo = basis === "month-end" ? last.yearAgo : total(months.map((m) => m.yearAgo));
    return [{ period, value, yearAgo, months: months.map((m) => m.period), growth: growthOf(value, yearAgo), complete: months.length === 3 }];
  });
}

/**
 * Change in reported sales on the same quarter a year earlier, by the quarter's last month.
 * "Sep 2026 (S)" is a quarter of standalone accounts, never set against a consolidated one.
 */
export function salesGrowth(statements: Partial<Record<StatementKind, StatementGrid>>): Map<string, number> {
  const quarters = quarterlyPerformance(statements).flatMap(({ period, revenue }) => {
    const m = /^([A-Z][a-z]{2}) (\d{4})( \(S\))?$/.exec(period);
    const month = m ? MONTHS_SHORT.indexOf(m[1]) + 1 : 0;
    return m && month > 0 && revenue !== null ? [{ period: `${m[2]}-${String(month).padStart(2, "0")}-01`, standalone: m[3] !== undefined, revenue }] : [];
  });
  return new Map(quarters.flatMap(({ period, standalone, revenue }) => {
    const yearAgo = quarters.find((q) => q.period === monthShift(period, -12) && q.standalone === standalone);
    const change = growthOf(revenue, yearAgo?.revenue ?? null);
    return change === null ? [] : [[period, change] as const];
  }));
}

// --- how figures read ----------------------------------------------------------------------

const LAKH = 100_000;
const CRORE = 10_000_000;
const inIndian = (n: number, digits: number) => n.toLocaleString("en-IN", { maximumFractionDigits: digits });
/** Always two decimals, so 1.10 and 1.18 line up in a column. */
const twoDecimals = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function figureText(metric: Metric, value: number): string {
  if (METRICS[metric].unit === "crore") return value >= LAKH ? `₹${twoDecimals(value / LAKH)} lakh crore` : `₹${inIndian(value, 0)} crore`;
  return value >= CRORE ? `${twoDecimals(value / CRORE)} crore` : value >= LAKH ? `${twoDecimals(value / LAKH)} lakh` : inIndian(value, 0);
}
/** The same for a chart's axis, where the full words would wrap on a phone. */
export function axisText(metric: Metric, value: number): string {
  // Joined by a no-break space: a chart breaks a label wherever it finds an ordinary one.
  if (METRICS[metric].unit === "crore") return `₹${shortCrore(value).replace(" ", "\u00a0")}`;
  return value >= CRORE ? `${inIndian(value / CRORE, 1)}\u00a0Cr` : value >= LAKH ? `${inIndian(value / LAKH, 1)}L` : inIndian(value, 0);
}
export const changeText = (pct: number | null): string => (pct === null ? "—" : `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`);

// --- stored rows ---------------------------------------------------------------------------

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** The figures of one company and its industry, or of every company when none is named. */
export async function getIndicators(symbol?: string): Promise<Indicator[]> {
  const query = table("company_indicators").select("symbol,metric,points");
  const { data, error } = await (symbol ? query.in("symbol", [symbol, INDUSTRY]).in("metric", sectorOf(symbol)?.metrics ?? []) : query);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Indicator[];
}

export const industryOf = (rows: Indicator[], metric: Metric): Indicator | undefined => rows.find((r) => r.symbol === INDUSTRY && r.metric === metric);

export type ResultState = { kind: "declared" | "due"; on: string } | { kind: "waiting" };
export type ResultDates = { declared: { symbol: string; period_end: string; filed_at: string }[]; due: { symbol: string; event_date: string }[] };

/** Whether the results for the quarter are out: declared, a board meeting named, or neither. */
export function resultState(symbol: string, quarter: string, dates: ResultDates): ResultState {
  const filed = dates.declared.find((d) => d.symbol === symbol && d.period_end.slice(0, 7) === quarter.slice(0, 7));
  if (filed) return { kind: "declared", on: filed.filed_at.slice(0, 10) };
  const due = dates.due.filter((d) => d.symbol === symbol).map((d) => d.event_date).sort()[0];
  return due ? { kind: "due", on: due } : { kind: "waiting" };
}

const COVERED = [...new Set(SECTORS.flatMap((s) => s.companies.map(([symbol]) => symbol)))];

export async function getResultDates(today: string): Promise<ResultDates> {
  const [declared, due] = await Promise.all([
    table("stock_result_dates").select("symbol,period_end,filed_at").in("symbol", COVERED).gte("period_end", monthShift(today, -7)).order("filed_at"),
    table("corporate_calendar").select("symbol,event_date").in("symbol", COVERED).gte("event_date", today).ilike("purpose", "%result%"),
  ]);
  const error = declared.error ?? due.error;
  if (error) throw new Error(error.message);
  return { declared: declared.data as unknown as ResultDates["declared"], due: due.data as unknown as ResultDates["due"] };
}

export type CompanyUpdate = { news_id: string; symbol: string; subject: string; url: string | null; published_at: string };

const LONGEST_SUBJECT = 80;
/** A filing's own heading, or what it is about when the heading is only the rule it was filed under. */
export function updateTitle(subject: string): string {
  const text = decodeEntities(subject).replace(/^Announcement under Regulation 30 \(LODR\)-/i, "").replace(/''/g, "'").trim();
  if (/^monthly business updates?$/i.test(text)) return "Monthly business update";
  const quotesRule = /^(announcement|disclosure|intimation|pursuant)\b/i;
  // "Announcement Under Regulation 30 … 2015 - Business Updates For Q2 FY 2026-27" says it after the dash.
  const heading = quotesRule.test(text) ? / - (\S.*(?:updates?|figures|numbers|production|sales)\b.*)$/i.exec(text)?.[1] ?? text : text;
  if (heading.length <= LONGEST_SUBJECT && !quotesRule.test(heading)) return heading;
  if (/provisional/i.test(text)) return "Provisional business figures";
  if (/production/i.test(text)) return "Production figures";
  return /sales/i.test(text) ? "Sales figures" : "Business update";
}

/** Business updates companies filed with BSE since a date, newest first: one company's, or everyone's. */
export async function getCompanyUpdates(since: string, symbol?: string): Promise<CompanyUpdate[]> {
  const rows = await allPages<{ news_id: string; symbol: string; subject: string; attachment_url: string | null; published_at: string }>((from, to) => {
    const query = table("company_updates").select("news_id,symbol,subject,attachment_url,published_at").gte("published_at", since);
    return (symbol ? query.eq("symbol", symbol) : query).order("published_at", { ascending: false }).order("news_id").range(from, to) as never;
  });
  return rows.map((r) => ({
    news_id: r.news_id, symbol: r.symbol, subject: updateTitle(r.subject), published_at: r.published_at,
    url: r.attachment_url && /^https:\/\/(www\.)?bseindia\.com\//.test(r.attachment_url) ? r.attachment_url : null,
  }));
}
