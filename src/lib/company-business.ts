import type { GroupMember } from "../../supabase/functions/_shared/filing-group";
import { memberKey } from "../../supabase/functions/_shared/filing-group";
import { couldBePerson } from "../../supabase/functions/_shared/filing-privacy";
import type { Business, Holding, YearPair } from "../../supabase/functions/_shared/filing-business";
import type { Sustainability } from "../../supabase/functions/_shared/filing-sustainability";

export type GroupCompany = GroupMember & { pct: number | null };

/** The group as the related-party filing names it, with stakes and further companies from the yearly report. */
export function mergeGroup(members: readonly GroupMember[], holdings: readonly Holding[]): GroupCompany[] {
  const stakes = new Map(holdings.map((h) => [memberKey(h.name), h]));
  const known = new Set(members.map((m) => memberKey(m.name)));
  const more = holdings.flatMap((h): GroupCompany[] => (h.role && !known.has(memberKey(h.name)) ? [{ name: h.name, role: h.role, pct: h.pct }] : []));
  // Rows stored before the job left people out still carry them.
  return [...members.map((m) => ({ ...m, pct: stakes.get(memberKey(m.name))?.pct ?? null })), ...more].filter((m) => !couldBePerson(m.name));
}

export type LineOfBusiness = Business["activities"][number];

/**
 * The company's lines of business, once each. Many reports give one activity several times with nothing to
 * tell the rows apart, or repeat the product list; those add nothing and are left out.
 */
export function linesOfBusiness(report: Pick<Sustainability, "products" | "business">): LineOfBusiness[] {
  const lines = new Map<string, LineOfBusiness>();
  for (const a of report.business?.activities ?? []) {
    const id = `${memberKey(a.name)}|${memberKey(a.detail ?? "")}`;
    const known = lines.get(id);
    lines.set(id, known ? { ...known, pct: known.pct === null && a.pct === null ? null : (known.pct ?? 0) + (a.pct ?? 0) } : a);
  }
  const products = new Set(report.products.map((p) => memberKey(p.name)));
  // "Lighting" and "Lighting Solutions": the same shares in both lists are the same businesses under other names.
  const split = (rows: readonly { pct: number | null }[]) => rows.map((r) => r.pct).sort().join();
  if (lines.size > 1 && lines.size === report.products.length && [...lines.values()].every((l) => l.pct !== null) && split([...lines.values()]) === split(report.products)) return [];
  const found = [...lines.values()].map((l) => (l.detail && memberKey(l.detail) === memberKey(l.name) ? { ...l, detail: null } : l));
  return found.every((l) => products.has(memberKey(l.name)) && (!l.detail || products.has(memberKey(l.detail)))) ? [] : found;
}

export type ShareKey = "dealers" | "top_dealers" | "sold_to_group" | "india" | "small_producers" | "traders" | "bought_from_group" | "payable_days";
/** One reported figure; `count` is how many dealers or trading houses there were. */
export type TradeShare = { key: ShareKey; value: string; before: string | null; count: number | null };

const figure = (n: number, unit: string) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}${unit}`;

function share(key: ShareKey, pair: YearPair | null | undefined, unit = "%", counts?: YearPair | null): TradeShare[] {
  if (!pair || pair[0] === null) return [];
  return [{ key, value: figure(pair[0], unit), before: pair[1] === null ? null : figure(pair[1], unit), count: counts?.[0] || null }];
}

/** How the company sells and buys, from the shares it reported. */
export function tradeShares(business: Business | undefined): { sells: TradeShare[]; buys: TradeShare[] } {
  if (!business) return { sells: [], buys: [] };
  const { selling: s, buying: b } = business;
  return {
    sells: [...share("dealers", s.dealers_pct, "%", s.dealers), ...share("top_dealers", s.top_dealers_pct), ...share("sold_to_group", s.group_pct)],
    buys: [
      ...share("india", b.india_pct), ...share("small_producers", b.small_producers_pct), ...share("traders", b.traders_pct, "%", b.traders),
      ...share("bought_from_group", b.group_pct), ...share("payable_days", b.payable_days, " days"),
    ],
  };
}

export type Reach = { countries: number | null; states: number | null; exports: number | null; sites: { place: "india" | "abroad"; plants: number | null; offices: number | null }[] };

/** Where the company works. Some companies file 0 for a question they skipped, so a zero says nothing except for exports. */
export function reachOf(report: Sustainability | null | undefined): Reach | null {
  if (!report) return null;
  const r = report.reach;
  const some = (n: number | null) => n || null;
  const sites = [
    { place: "india" as const, plants: some(r.plants_india), offices: some(r.offices_india) },
    { place: "abroad" as const, plants: some(r.plants_abroad), offices: some(r.offices_abroad) },
  ].filter((s) => s.plants !== null || s.offices !== null);
  const reach = { countries: some(r.countries), states: some(r.states), exports: r.exports_pct, sites };
  return reach.countries || reach.states || reach.exports !== null || sites.length > 0 ? reach : null;
}
