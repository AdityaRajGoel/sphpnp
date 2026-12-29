/** Central bank policy rates from the BIS, as sync-world stores them, and how each country stands. */
import { supabase } from "@/integrations/supabase/client";
import { policyRates as rbiRates } from "@/lib/economy";
import { COUNTRIES, INDIA } from "@/lib/market-reports";
import { plain, type RatePoint } from "@/lib/world-instruments";
import { allPages } from "../../supabase/functions/_shared/paging";

export const POLICY_LABELS: Record<string, string> = {
  ARG: "Argentina", AUS: "Australia", BRA: "Brazil", CAN: "Canada", CHE: "Switzerland", CHL: "Chile", CHN: "China", COL: "Colombia",
  CZE: "Czechia", DNK: "Denmark", EMU: "Euro area", GBR: "United Kingdom", HKG: "Hong Kong", HUN: "Hungary", IDN: "Indonesia",
  IND: "India", ISL: "Iceland", ISR: "Israel", JPN: "Japan", KOR: "South Korea", KWT: "Kuwait", MAR: "Morocco", MEX: "Mexico",
  MKD: "North Macedonia", MYS: "Malaysia", NOR: "Norway", NZL: "New Zealand", PER: "Peru", PHL: "Philippines", POL: "Poland",
  ROU: "Romania", RUS: "Russia", SAU: "Saudi Arabia", SRB: "Serbia", SWE: "Sweden", THA: "Thailand", TUR: "Turkey",
  USA: "United States", ZAF: "South Africa",
};

export type PolicyRate = {
  code: string; label: string; href: string | null;
  rate: number; date: string;
  changed: { date: string; size: number } | null;
  yearAgo: number | null;
  high: number;
};

/** A figure this much older than the newest one may have been changed since: Morocco's stopped four months back. */
const STALE_DAYS = 75;
const SINCE = "2010-01-01";
/** Reaches the month a year before the oldest figure still shown. */
const MONTHS_READ = 16;

/** The month a year before a day, as the monthly series writes it. */
const yearBefore = (day: string) => `${Number(day.slice(0, 4)) - 1}${day.slice(4, 7)}-01`;

function countryRate(code: string, months: RatePoint[], days: RatePoint[]): PolicyRate {
  const latest = days[days.length - 1];
  const at = days.reduce((found, p, i) => (i > 0 && p.value !== days[i - 1].value ? i : found), 0);
  return {
    code, label: POLICY_LABELS[code] ?? code, href: COUNTRIES.find((c) => c.code === code)?.href ?? null,
    rate: latest.value, date: latest.period,
    changed: at > 0 ? { date: days[at].period, size: days[at].value - days[at - 1].value } : null,
    yearAgo: months.find((p) => p.period === yearBefore(latest.period))?.value ?? null,
    high: Math.max(...months.map((p) => p.value), ...days.map((p) => p.value)),
  };
}

/** One line per country still reporting, by name. */
export function policyRates(points: RatePoint[]): PolicyRate[] {
  const series = new Map<string, RatePoint[]>();
  for (const p of [...points].sort((a, b) => a.period.localeCompare(b.period))) {
    const held = series.get(p.series);
    if (held) held.push({ ...p, value: Number(p.value) });
    else series.set(p.series, [{ ...p, value: Number(p.value) }]);
  }
  const found = [...series].flatMap(([name, days]) => {
    const [kind, code] = name.split(":");
    return kind === "BISPOLD" ? [countryRate(code, series.get(`BISPOL:${code}`) ?? [], days)] : [];
  });
  const newest = Math.max(...found.map((r) => Date.parse(r.date)));
  // India comes from the RBI, whose record is current even when a rate has stood for months.
  return found.filter((r) => r.code === INDIA || newest - Date.parse(r.date) <= STALE_DAYS * 86_400_000).sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * The BIS rows with India's days taken from the RBI's own record. The BIS hears from India late: on
 * 30 Dec 2026 it still had 5.50% of October, when the RBI had gone to 6% on 4 December.
 */
export function withRbi(bis: RatePoint[], rbi: { effective_date: string; repo_rate: number }[]): RatePoint[] {
  if (bis.length === 0) return [];
  const days = rbi.filter((r) => r.effective_date >= SINCE).map((r) => ({ series: `BISPOLD:${INDIA}`, period: r.effective_date, value: r.repo_rate }));
  return [...bis.filter((p) => p.series !== `BISPOLD:${INDIA}`), ...days];
}

/** What the table needs of every country, or every row of the countries asked for. */
export async function getPolicyRates(codes?: string[]): Promise<RatePoint[]> {
  const [bis, rbi] = await Promise.all([bisRows(codes), !codes || codes.includes(INDIA) ? rbiRates() : []]);
  return withRbi(bis, rbi);
}

/** For every country: its marked days, which include the highest, and the last months. India's highest is in its months. */
function bisRows(codes?: string[]): Promise<RatePoint[]> {
  const now = new Date();
  const earliest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - MONTHS_READ, 1)).toISOString().slice(0, 10);
  return allPages<RatePoint>((from, to) => {
    const all = supabase.from("macro_monthly" as never).select("series,period,value").eq("source", "bis");
    const asked = codes ? all.in("series", codes.flatMap((c) => [`BISPOL:${c}`, `BISPOLD:${c}`])) : all.or(`series.like.BISPOLD:*,series.eq.BISPOL:${INDIA},period.gte.${earliest}`);
    return asked.order("series").order("period").range(from, to) as never;
  });
}

export const policyDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Two decimals, or three where the rate has them: the middle of the US range is 4.125. */
export const policyPercent = (value: number | null | undefined) => plain(value, "%", value && Math.round(value * 1000) % 10 ? 3 : 2);
