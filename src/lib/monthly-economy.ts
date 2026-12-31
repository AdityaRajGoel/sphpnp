/** The OECD's monthly and quarterly figures for one country's economy page. */
import { supabase } from "@/integrations/supabase/client";
import { OECD_MONTHLY, type MonthlyRow } from "../../supabase/functions/_shared/oecd-monthly";
import { allPages } from "../../supabase/functions/_shared/paging";

export type MonthlyPoint = MonthlyRow;
export type FigureKey = "cpi" | "une" | "cli" | "hpi" | "rhp";
/** The newest period any country has in each kind of series, to tell who stopped reporting. */
export type Newest = Partial<Record<string, string>>;
export type Reading = { period: string; value: number };
export type EconomyFigure = { key: FigureKey; latest: Reading; yearBefore?: Reading; points: Reading[] };
export type MonthlyEconomyData = { points: MonthlyPoint[]; newest: Newest };

const YEARS = 10;
/** House prices come by the quarter and later, so they are allowed three quarters. */
const KINDS: { key: FigureKey; prefix: string; monthsBehind: number; house?: boolean }[] = [
  { key: "cpi", prefix: OECD_MONTHLY.CPI, monthsBehind: 6 },
  { key: "une", prefix: OECD_MONTHLY.UNE_LF_M, monthsBehind: 6 },
  { key: "cli", prefix: OECD_MONTHLY.LI, monthsBehind: 6 },
  { key: "hpi", prefix: OECD_MONTHLY.HPI, monthsBehind: 9, house: true },
  { key: "rhp", prefix: OECD_MONTHLY.RHP, monthsBehind: 9, house: true },
];

const monthNumber = (period: string): number => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7));

/** The series a country still reports. A house price figure is its index's change on a year earlier. */
export function economyFigures(points: MonthlyPoint[], newest: Newest, code: string): EconomyFigure[] {
  return KINDS.flatMap(({ key, prefix, monthsBehind, house }) => {
    const own = points.filter((p) => p.series === `${prefix}:${code}`).flatMap((p) => {
      const value = house ? p.change_pct : p.value;
      return value === null ? [] : [{ period: p.period, value }];
    });
    const latest = own.at(-1);
    const front = newest[prefix];
    if (!latest || (front && monthNumber(front) - monthNumber(latest.period) > monthsBehind)) return [];
    const yearBefore = own.find((p) => monthNumber(p.period) === monthNumber(latest.period) - 12);
    return [{ key, latest, yearBefore, points: own }];
  });
}

/** "Nov 2026", or "Jul–Sep 2026" for a quarterly figure. */
export function periodLabel(key: FigureKey, period: string): string {
  const date = new Date(`${period.slice(0, 10)}T00:00:00Z`);
  const month = (d: Date) => d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  if (key !== "hpi" && key !== "rhp") return `${month(date)} ${date.getUTCFullYear()}`;
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 1));
  return `${month(date)}–${month(end)} ${date.getUTCFullYear()}`;
}

const table = () => supabase.from("macro_monthly" as never);

async function newestOf(prefix: string): Promise<[string, string | undefined]> {
  const { data, error } = await table().select("period").eq("source", "oecd").like("series", `${prefix}:%`).order("period", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return [prefix, (data as { period: string }[] | null)?.[0]?.period];
}

/** Ten years of every monthly series for a country, past the 1,000 rows one answer holds. */
export async function getMonthlyEconomy(code: string): Promise<MonthlyEconomyData> {
  const series = KINDS.map((k) => `${k.prefix}:${code}`);
  const since = `${new Date().getUTCFullYear() - YEARS}-01-01`;
  const [rows, newest] = await Promise.all([
    allPages<MonthlyPoint>((from, to) => table().select("series,period,value,change_pct").eq("source", "oecd").in("series", series).gte("period", since).order("series").order("period").range(from, to) as never),
    Promise.all(KINDS.map((k) => newestOf(k.prefix))),
  ]);
  const points = rows.map((r) => ({ ...r, value: Number(r.value), change_pct: r.change_pct === null ? null : Number(r.change_pct) }));
  return { points, newest: Object.fromEntries(newest) };
}
