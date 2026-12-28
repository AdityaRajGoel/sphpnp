/**
 * One fund, many plans. AMFI lists a scheme code for each plan (direct and regular, and for
 * some funds older plans kept open), all under the fund's name. A fund's page puts them
 * together under one address made from that name. Pure: no I/O.
 */
import { normalizeCategory } from "./mf-category.ts";

export type PlanRow = {
  scheme_code: string;
  plan: "direct" | "regular";
  nav: number;
  nav_date: string;
  ret_1y: number | null;
  ret_3y: number | null;
  ret_5y: number | null;
};

const PLAN_TAIL = /[\s\-(]+(?:direct|regular|growth|cumulative|plan|option)\)?\s*$/i;
const OLD_NAME = /[\s(-]+(?:formerly|erstwhile|earlier known as|previously)\b[^)]*\)?/i;
const DAY_MS = 86_400_000;
/** Funds publish daily; a month without a NAV means a closed or wound-up plan. */
const CURRENT_DAYS = 31;

/** The fund's name without its plan and option words, which AMFI puts at the end. */
export function fundBaseName(schemeName: string): string {
  let name = schemeName.replace(OLD_NAME, "").trim();
  while (PLAN_TAIL.test(name)) name = name.replace(PLAN_TAIL, "");
  return name;
}

/** "HDFC Large Cap Fund - Growth Option - Direct Plan" -> "hdfc-large-cap-fund". */
export function fundSlug(schemeName: string): string {
  return fundBaseName(schemeName)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const record = (p: PlanRow): number => [p.ret_1y, p.ret_3y, p.ret_5y].filter((v) => v !== null).length;
const longestFirst = (a: PlanRow, b: PlanRow): number => record(b) - record(a) || Number(a.scheme_code) - Number(b.scheme_code);

/** The direct and the regular plan a fund's page opens on, and any further plans it also lists. */
export function plansOf<T extends PlanRow>(rows: readonly T[]): { direct: T | null; regular: T | null; others: T[] } {
  const sorted = [...rows].sort(longestFirst);
  const direct = sorted.find((r) => r.plan === "direct") ?? null;
  const regular = sorted.find((r) => r.plan === "regular") ?? null;
  return { direct, regular, others: sorted.filter((r) => r !== direct && r !== regular) };
}

/** The NAV date most plans share: overnight funds publish dates ahead over a weekend. */
export function usualNavDate(rows: readonly { nav_date: string }[]): string | null {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.nav_date, (counts.get(r.nav_date) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
}

export const isCurrent = (row: { nav_date: string }, usualDate: string): boolean =>
  Date.parse(usualDate) - Date.parse(row.nav_date) <= CURRENT_DAYS * DAY_MS;

/** What sync-mf-schemes stores beside AMFI's own columns, so a fund's page can find its plans and its category. */
export function fundFields(scheme: { scheme_name: string; category: string }): { slug: string; fund_group: string; fund_category: string } {
  const { group, name } = normalizeCategory(scheme.category);
  return { slug: fundSlug(scheme.scheme_name), fund_group: group, fund_category: name };
}
