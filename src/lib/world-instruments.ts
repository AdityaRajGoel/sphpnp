/** The stored figures behind the instrument pages, and how they read on the page. sync-world writes them each night. */
import { supabase } from "@/integrations/supabase/client";
import { INSTRUMENTS, instrumentOf } from "@/lib/market-pages";
import { isYearBefore, type Company, type Facts, type Statement } from "../../supabase/functions/_shared/world-company";
import type { GasStorage, Mood, Positions } from "../../supabase/functions/_shared/world-reports";
import type { LongReturns, LongStats, StoredStats } from "../../supabase/functions/_shared/world-stats";

export type { Company, Facts, GasStorage, LongReturns, LongStats, Mood, Positions, Statement, StoredStats };
export type Extra = { positions?: Positions[]; gas?: GasStorage; mood?: Mood };
export type StoredInstrument = { symbol: string; stats: StoredStats | null; company: Company | null; facts: Facts | null; extra: Extra | null };
/** What a table of several instruments needs, without anyone's accounts. */
export type LongRow = { symbol: string; name: string; returns: LongReturns | null; inr: LongReturns | null; years: LongStats["years"] | null; risk: LongStats["risk"] | null; facts: Facts | null };

/** The Nifty 50, stored beside the foreign markets to be compared with. */
export const NIFTY = "^NSEI";
const table = () => supabase.from("world_instruments" as never);

/** One instrument's figures, or null before the first night's run has reached it. */
export async function getInstrument(symbol: string): Promise<StoredInstrument | null> {
  const { data, error } = await table().select("symbol,stats,company,facts,extra").eq("symbol", symbol).maybeSingle();
  if (error) throw new Error(error.message);
  return data as StoredInstrument | null;
}

/** Long-run returns, risk and comparable figures of several instruments, in the order asked for. */
export async function getLongRows(symbols: string[]): Promise<LongRow[]> {
  const { data, error } = await table()
    .select("symbol,name,returns:stats->returns,inr:stats->inr,years:stats->years,risk:stats->risk,facts")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  const bySymbol = new Map(((data ?? []) as LongRow[]).map((r) => [r.symbol, r]));
  return symbols.flatMap((s) => bySymbol.get(s) ?? []);
}

/** The nearest companies in the same line of business, wherever they are listed. Narrowed here so a static page ships nine rows, not the whole sector. */
export async function getPeers(symbol: string): Promise<LongRow[]> {
  const sector = instrumentOf(symbol)?.item.sector;
  if (!sector) return [];
  const { data, error } = await table()
    .select("symbol,name,returns:stats->returns,inr:stats->inr,facts")
    .in("symbol", INSTRUMENTS.filter((i) => i.item.sector === sector).map((i) => i.item.symbol));
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as Omit<LongRow, "years" | "risk">[]).map((r) => ({ ...r, years: null, risk: null }));
  return nearestPeers(rows.filter((r) => r.facts?.cap_usd), symbol);
}

export type Benchmark = LongRow & { growth: LongStats["growth"] };
/** What an instrument is set beside: its market's own index, where there is one, and the Nifty 50. */
export async function getBenchmarks(symbols: string[]): Promise<Benchmark[]> {
  const { data, error } = await table()
    .select("symbol,name,returns:stats->returns,inr:stats->inr,years:stats->years,growth:stats->growth")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Omit<Benchmark, "risk" | "facts">[]).map((r) => ({ ...r, risk: null, facts: null }));
}

export type RatePoint = { series: string; period: string; value: number };
/** Ten-year and overnight interest rates by month, for each World Bank country code asked for. */
export async function getInterestRates(countries: string[], since: string): Promise<RatePoint[]> {
  const series = countries.flatMap((c) => [`OECD10Y:${c}`, `OECDON:${c}`]);
  const out: RatePoint[] = [];
  // Thirty countries over two years is past the 1,000 rows one answer can hold.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("macro_monthly" as never).select("series,period,value").eq("source", "oecd").in("series", series).gte("period", since).order("series").order("period").range(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as RatePoint[];
    out.push(...rows.map((r) => ({ ...r, value: Number(r.value) })));
    if (rows.length < 1000) return out;
  }
}

const MONTHS_CURRENT = 6;
const monthNumber = (period: string): number => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7));
/** The latest rate of a series, unless its country stopped reporting: a yield from two years ago does not belong beside this month's. */
export function currentRate(points: RatePoint[], series: string): RatePoint | undefined {
  const newest = Math.max(...points.map((p) => monthNumber(p.period)));
  const latest = points.filter((p) => p.series === series).at(-1);
  return latest && newest - monthNumber(latest.period) <= MONTHS_CURRENT ? latest : undefined;
}

// ---------------------------------------------------------------------------
// How figures read
// ---------------------------------------------------------------------------

/** Signed, one decimal: "+12.4%". A yield's change is in points. */
export function signed(value: number | null | undefined, unit: "%" | " pts" = "%", digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit}`;
}
export const signedTone = (value: number | null | undefined): string =>
  value === null || value === undefined || Math.abs(value) < 0.05 ? "text-muted-foreground" : value > 0 ? "text-gain" : "text-destructive";
export const plain = (value: number | null | undefined, unit = "", digits = 1): string =>
  value === null || value === undefined || !Number.isFinite(value) ? "—" : `${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−")}${unit}`;

/** Large rupee amounts the way Indian readers say them: "₹345.20 lakh crore", "₹8,214 crore". */
export function bigRupees(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const crore = value / 1e7;
  return crore >= 1e5
    ? `₹${(crore / 1e5).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lakh crore`
    : `₹${Math.round(crore).toLocaleString("en-IN")} crore`;
}
/** "$3.45 trillion", "$812 billion". */
export function bigDollars(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)} trillion`;
  return value >= 1e9 ? `$${(value / 1e9).toFixed(value >= 1e11 ? 0 : 1)} billion` : `$${Math.round(value / 1e6).toLocaleString("en-US")} million`;
}

export const CURRENCY_WORDS: Record<string, string> = { USD: "US dollars", EUR: "euros", GBP: "pounds", JPY: "yen", CNY: "yuan", KRW: "won", TWD: "Taiwan dollars", CHF: "Swiss francs", AUD: "Australian dollars", CAD: "Canadian dollars", HKD: "Hong Kong dollars", SGD: "Singapore dollars" };

export type Scale = { divide: number; name: string; digits: number };
/** One unit for a whole table of accounts, so its columns can be read across. */
export function scaleFor(values: (number | null)[]): Scale {
  const largest = Math.max(0, ...values.map((v) => Math.abs(v ?? 0)));
  if (largest >= 1e13) return { divide: 1e12, name: "trillion", digits: 2 };
  return largest >= 1e10 ? { divide: 1e9, name: "billion", digits: 1 } : { divide: 1e6, name: "million", digits: 0 };
}

export type StatementLine = { label: string; heading?: boolean; values: string[]; tones?: string[] };
const share = (top: number | null, bottom: number | null): number | null => (top !== null && bottom !== null && bottom > 0 ? (top / bottom) * 100 : null);
const change = (now: number | null, before: number | null | undefined): number | null => (now !== null && before && before > 0 ? (now / before - 1) * 100 : null);

const yearOnYear = (s: Statement, before: Statement | undefined, key: "revenue" | "net"): number | null => (isYearBefore(before, s) ? change(s[key], before?.[key]) : null);

type LineSpec = { label: string; pick: (s: Statement, before: Statement | undefined) => number | null; as: "amount" | "share" | "growth" | "times" };
const LINES: { title: string; lines: LineSpec[]; annualOnly?: true }[] = [
  { title: "Profit and loss", lines: [
    { label: "Revenue", pick: (s) => s.revenue, as: "amount" },
    { label: "Gross profit", pick: (s) => s.gross, as: "amount" },
    { label: "Operating profit", pick: (s) => s.operating, as: "amount" },
    { label: "Net profit", pick: (s) => s.net, as: "amount" },
  ] },
  { title: "Growth over the year before", annualOnly: true, lines: [
    { label: "Revenue growth", pick: (s, b) => yearOnYear(s, b, "revenue"), as: "growth" },
    { label: "Net profit growth", pick: (s, b) => yearOnYear(s, b, "net"), as: "growth" },
  ] },
  { title: "Margins", lines: [
    { label: "Gross margin", pick: (s) => share(s.gross, s.revenue), as: "share" },
    { label: "Operating margin", pick: (s) => share(s.operating, s.revenue), as: "share" },
    { label: "Net profit margin", pick: (s) => share(s.net, s.revenue), as: "share" },
  ] },
  { title: "Balance sheet", lines: [
    { label: "Total assets", pick: (s) => s.assets, as: "amount" },
    { label: "Shareholders' equity", pick: (s) => s.equity, as: "amount" },
    { label: "Total debt", pick: (s) => s.debt, as: "amount" },
    { label: "Cash", pick: (s) => s.cash, as: "amount" },
    { label: "Debt to equity", pick: (s) => (s.debt !== null && s.equity !== null && s.equity > 0 ? s.debt / s.equity : null), as: "times" },
    { label: "Current ratio", pick: (s) => (s.current_assets !== null && s.current_liabilities ? s.current_assets / s.current_liabilities : null), as: "times" },
  ] },
  { title: "Return on equity", annualOnly: true, lines: [{ label: "Return on equity", pick: (s) => share(s.net, s.equity), as: "share" }] },
  { title: "Cash flow", lines: [
    { label: "Cash from operations", pick: (s) => s.operating_cash, as: "amount" },
    { label: "Spent on assets", pick: (s) => s.capex, as: "amount" },
    { label: "Free cash flow", pick: (s) => s.free_cash, as: "amount" },
  ] },
];

function shown(value: number | null, as: LineSpec["as"], scale: Scale): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (as === "growth") return signed(value);
  if (as === "share") return plain(value, "%");
  if (as === "amount") return plain(value / scale.divide, "", scale.digits);
  return plain(value, "", 2);
}

/** A company's accounts as table sections, newest period first. A line nobody reported is left out, as banks report no gross profit. */
export function statementSections(statements: Statement[], annual: boolean): { scale: Scale; ends: string[]; sections: { title: string; lines: StatementLine[] }[] } {
  const scale = scaleFor(statements.flatMap((s) => [s.revenue, s.net]));
  const newest = [...statements].reverse();
  const sections = LINES.filter((group) => annual || !group.annualOnly).map((group) => ({
    title: group.title,
    lines: group.lines.flatMap((line): StatementLine[] => {
      const values = newest.map((s, i) => line.pick(s, newest[i + 1]));
      return values.every((v) => v === null) ? [] : [{ label: line.label, values: values.map((v) => shown(v, line.as, scale)), tones: line.as === "growth" ? values.map(signedTone) : undefined }];
    }),
  }));
  return { scale, ends: newest.map((s) => s.end), sections: sections.filter((s) => s.lines.length > 0) };
}

/** Dividends added up by calendar year, newest first; the running year may still be short of a payment. */
export function dividendsByYear(dividends: Company["dividends"]): { year: number; total: number; payments: number }[] {
  const years = new Map<number, { total: number; payments: number }>();
  for (const [date, amount] of dividends) {
    const year = Number(date.slice(0, 4));
    const sofar = years.get(year) ?? { total: 0, payments: 0 };
    years.set(year, { total: sofar.total + amount, payments: sofar.payments + 1 });
  }
  return [...years].map(([year, v]) => ({ year, ...v })).sort((a, b) => b.year - a.year);
}

const PEERS_SHOWN = 8;
/** The companies nearest in market value, with the company itself among them, largest first. */
export function nearestPeers(rows: LongRow[], symbol: string): LongRow[] {
  const own = rows.find((r) => r.symbol === symbol);
  const cap = (r: LongRow) => r.facts?.cap_usd ?? 0;
  if (!own) return [...rows].sort((a, b) => cap(b) - cap(a)).slice(0, PEERS_SHOWN);
  const distance = (r: LongRow) => Math.abs(Math.log(cap(r) / cap(own)));
  return [own, ...rows.filter((r) => r !== own).sort((a, b) => distance(a) - distance(b)).slice(0, PEERS_SHOWN)].sort((a, b) => cap(b) - cap(a));
}

/** "Germany" beside a company's name in a table of several countries. */
export const marketLabelOf = (symbol: string): string | null => instrumentOf(symbol)?.market.label ?? null;

export type GrowthLine = { name: string; growth: NonNullable<LongStats["growth"]> };
const LAKH = 100_000;
const monthsFrom = (from: string, count: number): string[] => {
  const start = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, i) => `${Math.floor((start + i) / 12)}-${String(((start + i) % 12) + 1).padStart(2, "0")}`);
};
/** Several ₹1 lakh lines started again from the first month all of them have, as chart rows by month. */
export function alignGrowth(lines: GrowthLine[]): { month: string; values: number[] }[] {
  if (lines.length === 0) return [];
  const byMonth = lines.map((l) => new Map(monthsFrom(l.growth.from, l.growth.inr.length).map((m, i) => [m, l.growth.inr[i]])));
  const shared = [...byMonth[0].keys()].filter((m) => byMonth.every((x) => x.has(m)));
  return shared.map((month) => ({ month, values: byMonth.map((x) => Math.round((x.get(month)! / x.get(shared[0])!) * LAKH)) }));
}
