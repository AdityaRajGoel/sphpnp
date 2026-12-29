import { supabase } from "@/integrations/supabase/client";
import { etfPath } from "@/lib/etf-page";
import { signedPercent } from "@/lib/format-market";
import { shortDate } from "@/lib/market-data";
import { cleanFundName, median } from "@/lib/mutual-funds";
import type { NavPoint } from "@/lib/sip-backtest";
import { isCurrent, plansOf, usualNavDate } from "../../supabase/functions/_shared/mf-funds";
import { allPages } from "../../supabase/functions/_shared/paging";
import { calendarYears } from "../../supabase/functions/_shared/world-stats";

/** /mutual-funds/<slug>: one fund with its plans, beside the other funds of its category. */
export type FundRow = {
  scheme_code: string; scheme_name: string; slug: string; amc: string | null; fund_group: string; fund_category: string;
  plan: "direct" | "regular"; isin: string | null; nse_symbol: string | null; nav: number; nav_date: string;
  ret_1m: number | null; ret_3m: number | null; ret_6m: number | null; ret_1y: number | null; ret_3y: number | null; ret_5y: number | null;
};
export type Fund = { name: string; slug: string; amc: string | null; group: string; category: string; direct: FundRow | null; regular: FundRow | null; others: FundRow[] };

export const HORIZONS = [
  { key: "ret_1m", label: "1 month" }, { key: "ret_3m", label: "3 months" }, { key: "ret_6m", label: "6 months" },
  { key: "ret_1y", label: "1 year" }, { key: "ret_3y", label: "3 years p.a." }, { key: "ret_5y", label: "5 years p.a." },
] as const;
export type Horizon = (typeof HORIZONS)[number]["key"];
export type Comparison = { key: Horizon; label: string; fund: number | null; median: number | null; position: number | null; of: number };

const COLUMNS = "scheme_code,scheme_name,slug,amc,fund_group,fund_category,plan,isin,nse_symbol,nav,nav_date,ret_1m,ret_3m,ret_6m,ret_1y,ret_3y,ret_5y";
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

export const fundPath = (slug: string): string => `/mutual-funds/${slug}`;
/** A listed ETF has one page, the listing's. */
export const pageOf = (row: { slug: string; nse_symbol: string | null }): string => (row.nse_symbol ? etfPath(row.nse_symbol) : fundPath(row.slug));

/** The rows stored at one address as one fund. */
export function fundFrom(rows: readonly FundRow[]): Fund | null {
  const plans = plansOf(rows);
  const lead = plans.direct ?? plans.regular;
  if (!lead) return null;
  return { name: cleanFundName(lead.scheme_name), slug: lead.slug, amc: lead.amc, group: lead.fund_group, category: lead.fund_category, ...plans };
}

/** One row per fund: a fund's older plans would otherwise count twice in its category. */
export function onePerFund(rows: readonly FundRow[]): FundRow[] {
  const usual = usualNavDate(rows);
  const current = usual ? rows.filter((r) => isCurrent(r, usual)) : [];
  const bySlug = new Map<string, FundRow[]>();
  for (const r of current) bySlug.set(r.slug, [...(bySlug.get(r.slug) ?? []), r]);
  return [...bySlug.values()].flatMap((plans) => { const { direct, regular } = plansOf(plans); return direct ?? regular ?? []; });
}

/** AMFI marks an ETF direct or regular at random: it has one plan, bought on the exchange. */
export const isEtf = (row: { fund_category: string }): boolean => row.fund_category.endsWith("ETFs");

/** The funds a plan is fairly set beside: direct with direct, regular with regular, since a direct plan costs less. */
export const comparable = (own: FundRow, peers: readonly FundRow[]): FundRow[] =>
  onePerFund(isEtf(own) ? peers : peers.filter((p) => p.plan === own.plan));

/** The fund's return beside its category's median, and where it falls when the category is sorted by that return. */
export function compareWithCategory(own: FundRow, peers: readonly FundRow[]): Comparison[] {
  const funds = comparable(own, peers);
  return HORIZONS.map(({ key, label }) => {
    const values = funds.map((f) => f[key]).filter((v): v is number => v !== null);
    const fund = own[key];
    return { key, label, fund, median: median(values), position: fund === null ? null : values.filter((v) => v > fund).length + 1, of: values.length };
  });
}

export const navCloses = (navs: readonly NavPoint[]) => navs.map((n) => ({ trade_date: n.date, close: n.nav }));

/** Each calendar year's change in NAV, from the last NAV of one December to the last of the next. */
export function calendarYearReturns(navs: readonly NavPoint[]): Map<number, number> {
  return calendarYears(new Map(navs.map((n) => [n.date.slice(0, 7), n.nav])), "price");
}

const cutAtWord = (text: string, max: number): string => (text.length <= max ? text : text.slice(0, max + 1).replace(/\s+\S*$/, ""));

/** "Large Cap fund", but "Index fund" and "Gold ETF": some categories already say what they are. */
export const categoryFund = (category: string): string =>
  /funds$/i.test(category) ? category.slice(0, -1) : /ETFs$/.test(category) ? category.slice(0, -1) : `${category} fund`;

export function otherFunds(category: string): string {
  const many = `${categoryFund(category)}s`;
  return many.startsWith("Other ") ? `${many} like this` : `Other ${many}`;
}

export function fundTitle(name: string): string {
  return [`${name}: NAV, Returns & Category Median`, `${name}: NAV and Returns`, `${name}: NAV`, name].find((t) => t.length <= TITLE_MAX) ?? cutAtWord(name, TITLE_MAX);
}

/** "₹123.4567": NAVs are published to four decimals. */
export const navText = (nav: number): string => `₹${nav.toLocaleString("en-IN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

export function fundDescription(fund: Fund): string {
  const row = fund.direct ?? fund.regular!;
  const parts = [
    `${fund.name}: NAV ${navText(row.nav)} on ${shortDate(row.nav_date)}`,
    row.ret_3y !== null ? `, ${signedPercent(row.ret_3y)} a year over three years` : row.ret_1y !== null ? `, ${signedPercent(row.ret_1y)} in a year` : "",
    `. ${categoryFund(fund.category)}, set beside its category.`,
  ];
  const full = parts.join("");
  return full.length <= DESCRIPTION_MAX ? full : `${parts[0]}${parts[1]}.`.slice(0, DESCRIPTION_MAX);
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const toRow = (r: FundRow): FundRow => ({
  ...r, nav: Number(r.nav), ret_1m: num(r.ret_1m), ret_3m: num(r.ret_3m), ret_6m: num(r.ret_6m), ret_1y: num(r.ret_1y), ret_3y: num(r.ret_3y), ret_5y: num(r.ret_5y),
});
const table = () => supabase.from("mf_schemes" as never) as ReturnType<typeof supabase.from>;
type Answer = PromiseLike<{ data: FundRow[] | null; error: { message: string } | null }>;

/** The fund at an address with every fund of its category, or null when there is none. */
export async function loadFund(slug: string): Promise<{ fund: Fund; peers: FundRow[] } | null> {
  const { data, error } = await (table().select(COLUMNS).eq("slug", slug).order("scheme_code") as unknown as Answer);
  if (error) throw new Error(error.message);
  const fund = fundFrom((data ?? []).map(toRow));
  if (!fund) return null;
  const peers = await allPages<FundRow>((from, to) =>
    table().select(COLUMNS).eq("fund_category", fund.category).eq("fund_group", fund.group).order("scheme_code").range(from, to) as unknown as Answer);
  return { fund, peers: peers.map(toRow) };
}
