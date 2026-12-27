import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** The US Treasury's debt figures (written by sync-world's reports step), and what the page says about them. */
export type DebtPoint = { series: string; period: string; value: number };
/** A figure, the day it stands for, and the same figure a year earlier. Money in billions of dollars. */
export type Compared = { period: string; value: number; yearAgo: number | null };
export type Holder = { country: string; value: number; yearAgo: number | null };
export type UsDebtFacts = {
  debt: Compared;
  rate: Compared | null;
  /** Interest over the twelve months to `period`, beside the twelve before. */
  interest: Compared | null;
  trend: { period: string; value: number }[];
  holders: Holder[];
  foreign: { period: string; value: number } | null;
};

const HOLDER = "USHOLDER:";
const TOTAL = "Grand Total";
const month = (period: string) => period.slice(0, 7);
const yearBefore = (period: string) => `${Number(period.slice(0, 4)) - 1}${period.slice(4, 7)}`;
const monthsApart = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

/** One point a month, oldest first. A month still running is stored again each week, so its newest day wins. */
function monthly(points: DebtPoint[], series: string): DebtPoint[] {
  const own = points.filter((p) => p.series === series).sort((a, b) => a.period.localeCompare(b.period));
  return [...new Map(own.map((p) => [month(p.period), p])).values()];
}

function compared(line: DebtPoint[]): Compared | null {
  const latest = line.at(-1);
  if (!latest) return null;
  return { period: latest.period, value: latest.value, yearAgo: line.find((p) => month(p.period) === yearBefore(latest.period))?.value ?? null };
}

/** Twelve months added up, only if all twelve are there. */
function yearTo(line: DebtPoint[], end: number): number | null {
  const twelve = line.slice(Math.max(0, end - 11), end + 1);
  const whole = twelve.length === 12 && monthsApart(twelve[0].period, twelve[11].period) === 11;
  return whole ? Number(twelve.reduce((sum, p) => sum + p.value, 0).toFixed(1)) : null;
}

export function usDebtFacts(points: DebtPoint[]): UsDebtFacts | null {
  const line = monthly(points, "USDEBT");
  const debt = compared(line);
  if (!debt) return null;
  const paid = monthly(points, "USINTEREST");
  const lastYear = yearTo(paid, paid.length - 1);
  const total = monthly(points, HOLDER + TOTAL).at(-1);
  const countries = [...new Set(points.filter((p) => p.series.startsWith(HOLDER) && p.series !== HOLDER + TOTAL).map((p) => p.series))];
  const holders = countries.flatMap((series) => {
    const figure = compared(monthly(points, series));
    return figure && total && figure.period === total.period ? [{ country: series.slice(HOLDER.length), value: figure.value, yearAgo: figure.yearAgo }] : [];
  });
  return {
    debt,
    rate: compared(monthly(points, "USDEBTRATE")),
    interest: lastYear === null ? null : { period: paid.at(-1)!.period, value: lastYear, yearAgo: yearTo(paid, paid.length - 13) },
    trend: line.map(({ period, value }) => ({ period, value })),
    holders: [...holders].sort((a, b) => b.value - a.value),
    foreign: total ? { period: total.period, value: total.value } : null,
  };
}

export async function getUsDebt(): Promise<UsDebtFacts | null> {
  const points = await allPages<DebtPoint>((from, to) =>
    (supabase.from("macro_monthly" as never) as ReturnType<typeof supabase.from>)
      .select("series,period,value").eq("source", "ustreasury").order("series").order("period").range(from, to) as unknown as PromiseLike<{ data: DebtPoint[] | null; error: { message: string } | null }>);
  return usDebtFacts(points.map((p) => ({ ...p, value: Number(p.value) })));
}
