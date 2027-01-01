/** NSE's cash market session by session and month by month (market_activity_daily, migration 20270102100000). */
import { supabase } from "@/integrations/supabase/client";

export type ActivityDay = { trade_date: string; value_cr: number; trades: number | null; market_cap_cr: number | null };
export type ActivityMonth = { month: string; sessions: number; value_cr: number; trades: number | null; last_date: string; market_cap_cr: number | null };
/** A span's averages. `change` is the average daily value against the span before, in per cent. */
export type ActivityYear = { year: number; sessions: number; daily_cr: number; daily_trades: number | null; trade_rupees: number | null; market_cap_cr: number | null; change: number | null };

const CRORE = 10_000_000;
/** About a month: a year only days old says nothing against a full one. */
const FEWEST_SESSIONS = 20;
const numeric = <T extends object>(row: T, keys: (keyof T)[]): T => ({ ...row, ...Object.fromEntries(keys.map((k) => [k, row[k] === null ? null : Number(row[k])])) });

/** The average size of one trade, in rupees. */
export const tradeSize = (value_cr: number, trades: number | null): number | null => (trades ? (value_cr * CRORE) / trades : null);

/** Calendar years, newest first. The first stored year is left without a change. */
export function activityYears(months: readonly ActivityMonth[]): ActivityYear[] {
  const groups = new Map<number, ActivityMonth[]>();
  for (const m of months) {
    const year = Number(m.month.slice(0, 4));
    groups.set(year, [...(groups.get(year) ?? []), m]);
  }
  const years = [...groups].sort((a, b) => a[0] - b[0]).map(([year, list]) => {
    const total = (pick: (m: ActivityMonth) => number) => list.reduce((sum, m) => sum + pick(m), 0);
    const sessions = total((m) => m.sessions), value = total((m) => m.value_cr);
    const trades = list.some((m) => m.trades === null) ? null : total((m) => m.trades ?? 0);
    const last = list.reduce((a, b) => (b.last_date > a.last_date ? b : a));
    return { year, sessions, daily_cr: value / sessions, daily_trades: trades === null ? null : trades / sessions, trade_rupees: tradeSize(value, trades), market_cap_cr: last.market_cap_cr };
  });
  return years.map((y, i) => ({ ...y, change: i > 0 && y.sessions >= FEWEST_SESSIONS && years[i - 1].year === y.year - 1 ? (y.daily_cr / years[i - 1].daily_cr - 1) * 100 : null })).reverse();
}

/** The newest session beside the average of the sessions before it. `days` is newest first. */
export function againstAverage(days: readonly ActivityDay[], sessions = 20): number | null {
  const before = days.slice(1, sessions + 1);
  if (before.length < sessions) return null;
  return (days[0].value_cr / (before.reduce((sum, d) => sum + d.value_cr, 0) / sessions) - 1) * 100;
}

const DAY_KEYS: (keyof ActivityDay)[] = ["value_cr", "trades", "market_cap_cr"];
const days = () => supabase.from("market_activity_daily" as never).select("trade_date,value_cr,trades,market_cap_cr");

/** The newest sessions, newest first. */
export async function loadActivityDays(limit: number): Promise<ActivityDay[]> {
  const { data, error } = await days().order("trade_date", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ActivityDay[]).map((d) => numeric(d, DAY_KEYS));
}

/** The sessions with the most value traded. */
export async function loadBusiestDays(limit: number): Promise<ActivityDay[]> {
  const { data, error } = await days().order("value_cr", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ActivityDay[]).map((d) => numeric(d, DAY_KEYS));
}

/** Every month, oldest first: about 130 rows, far under the 1,000-row cap. */
export async function loadActivityMonths(): Promise<ActivityMonth[]> {
  const { data, error } = await supabase.from("market_activity_months" as never).select("month,sessions,value_cr,trades,last_date,market_cap_cr").order("month").limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ActivityMonth[]).map((m) => numeric(m, ["sessions", "value_cr", "trades", "market_cap_cr"]));
}
