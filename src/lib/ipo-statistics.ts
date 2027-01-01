/** How listed IPOs did as groups: by month, by demand and by lead manager. Every figure is against the issue price. */
import type { Ipo } from "@/lib/ipo";
import { managerKey, median } from "@/lib/ipo-compare";

const MIN_MANAGER_ISSUES = 4;
/** Times subscribed, as the edges between groups. */
const DEMAND = [2, 10, 50];

export type IpoGroup = {
  key: string; name: string; count: number; raisedCr: number;
  /** The middle issue's close on its first day, percent against the issue price. */
  firstDay: number | null; /** Percent of issues that closed the first day above it. */ above: number | null;
  /** The same at the latest close. */
  now: number | null; aboveNow: number | null;
};

const known = (issues: readonly Ipo[], of: (i: Ipo) => number | null | undefined): number[] => issues.flatMap((i) => of(i) ?? []);
const shareAbove = (values: number[]): number | null => (values.length ? (values.filter((v) => v > 0).length / values.length) * 100 : null);

export function groupOf(key: string, name: string, issues: readonly Ipo[]): IpoGroup {
  const [first, now] = [known(issues, (i) => i.listing_day_close_gain_pct), known(issues, (i) => i.gain_since_issue_pct)];
  return { key, name, count: issues.length, raisedCr: known(issues, (i) => i.issue_size_crore).reduce((a, b) => a + b, 0), firstDay: median(first), above: shareAbove(first), now: median(now), aboveNow: shareAbove(now) };
}

/** Issues that listed in the twelve months to `today`, newest first. */
export function listedInYear(ipos: readonly Ipo[], today: string): Ipo[] {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return ipos.filter((i) => i.status === "listed" && i.listing_date !== null && i.listing_date > yearAgo && i.listing_date <= today)
    .sort((a, b) => b.listing_date!.localeCompare(a.listing_date!));
}

const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export function byMonth(issues: readonly Ipo[]): IpoGroup[] {
  const months = [...new Set(issues.map((i) => i.listing_date!.slice(0, 7)))].sort().reverse();
  return months.map((m) => groupOf(m, monthLabel(m), issues.filter((i) => i.listing_date!.startsWith(m))));
}

export const byBoard = (issues: readonly Ipo[]): IpoGroup[] =>
  ([["mainboard", "Main board"], ["sme", "SME"]] as const).flatMap(([board, name]) => { const own = issues.filter((i) => i.board === board); return own.length ? [groupOf(board, name, own)] : []; });

/** Least wanted first. An issue without a subscription figure is in no group. */
export function byDemand(issues: readonly Ipo[]): IpoGroup[] {
  const edges = [0, ...DEMAND, Infinity];
  return edges.slice(0, -1).flatMap((from, i) => {
    const to = edges[i + 1];
    const own = issues.filter((x) => x.subscription_total !== null && x.subscription_total >= from && x.subscription_total < to);
    const name = from === 0 ? `Under ${to} times` : to === Infinity ? `${from} times or more` : `${from} to ${to} times`;
    return own.length ? [groupOf(String(from), name, own)] : [];
  });
}

/** Managers with enough issues for a middle to mean something, busiest first. An issue with several managers counts for each. */
export function byManager(issues: readonly Ipo[]): IpoGroup[] {
  const names = new Map<string, string>();
  const own = new Map<string, Ipo[]>();
  for (const issue of issues) for (const [key, name] of new Map((issue.lead_managers ?? []).map((n) => [managerKey(n), n]))) {
    if (!key) continue;
    names.set(key, names.get(key) ?? name);
    own.set(key, [...(own.get(key) ?? []), issue]);
  }
  return [...own].filter(([, list]) => list.length >= MIN_MANAGER_ISSUES).map(([key, list]) => groupOf(key, names.get(key)!.replace(/\.(?=\w)/g, ". "), list))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The furthest first-day closes each way. */
export function firstDayExtremes(issues: readonly Ipo[], count: number): { up: Ipo[]; down: Ipo[] } {
  const sorted = issues.filter((i) => i.listing_day_close_gain_pct != null).sort((a, b) => b.listing_day_close_gain_pct! - a.listing_day_close_gain_pct!);
  return { up: sorted.filter((i) => i.listing_day_close_gain_pct! > 0).slice(0, count), down: sorted.filter((i) => i.listing_day_close_gain_pct! < 0).slice(-count).reverse() };
}
