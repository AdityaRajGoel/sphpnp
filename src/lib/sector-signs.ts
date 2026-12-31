import { supabase } from "@/integrations/supabase/client";
import { figureText, growthOf, monthLabel, SECTORS as PUBLISHERS } from "@/lib/early-numbers";
import { getReport, monthName } from "@/lib/market-reports";
import { signedPercent } from "@/lib/format-market";
import type { Indicator, Metric } from "../../supabase/functions/_shared/company-indicators";
import { INDUSTRY } from "../../supabase/functions/_shared/company-indicators";
import type { IndiaReports } from "../../supabase/functions/_shared/india-economy";

/**
 * "Vital signs" of a sector: official monthly and quarterly figures already stored for its
 * industry, each set beside a year earlier. A figure that is missing or has stopped arriving
 * is left out, never shown as zero.
 */

export type Sign = {
  id: string; label: string; explains: string; value: string;
  /** Percent change on a year earlier, or the figure itself where it already is one. */
  change: number | null; changeText: string | null;
  yearAgo: string | null;
  period: string; source: string; href: string;
};

export type Commodity = { slug: string; symbol: string; last: number; year: number | null; unit: string | null; as_of: string };
export type RateRow = { effective_date: string; repo_rate: number };
export type Month = { month: string; value: number };

export type SignData = {
  indicators?: Indicator[] | null;
  industry?: IndiaReports["india-industry"] | null;
  prices?: IndiaReports["india-prices"] | null;
  commodities?: Commodity[] | null;
  rates?: RateRow[] | null;
  sip?: Month[] | null;
  fundAssets?: Month[] | null;
};
export type Source = keyof SignData;
type Spec = { needs: Source; build: (data: SignData, today: string) => Sign | null };

const STALE_MONTHLY_DAYS = 200;
const STALE_PRICE_DAYS = 14;
const MOSPI = "Ministry of Statistics and Programme Implementation";

const daysBetween = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
export const yearEarlier = (period: string): string => `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;
const fresh = (period: string, today: string, limit = STALE_MONTHLY_DAYS) => daysBetween(period, today) <= limit;
const fullDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const onAYear = (change: number | null) => (change === null ? null : `${signedPercent(change, 1)} on a year earlier`);

/** The newest month and the same month a year before, which is absent when that month is missing. */
export function latestAgainstYear(months: readonly Month[]): { period: string; value: number; before: number | null } | null {
  const latest = [...months].sort((a, b) => a.month.localeCompare(b.month)).at(-1);
  if (!latest) return null;
  return { period: latest.month, value: latest.value, before: months.find((m) => m.month === yearEarlier(latest.month))?.value ?? null };
}

/** An industry body's own total, from company_indicators. */
function industryTotal(metric: Metric, label: string, explains: string): Spec {
  return { needs: "indicators", build: (data, today) => {
    const points = data.indicators?.find((i) => i.symbol === INDUSTRY && i.metric === metric)?.points ?? [];
    const last = points.at(-1);
    if (!last || !fresh(last[0], today)) return null;
    const [period, value, stored] = last;
    const before = stored ?? points.find((p) => p[0] === yearEarlier(period))?.[1] ?? null;
    const yearToDate = metric.startsWith("general_");
    // April opens the financial year, so April's total is that month alone.
    const month = monthLabel(period);
    const change = growthOf(value, before);
    return {
      id: metric, label, explains,
      value: figureText(metric, value),
      change, changeText: onAYear(change),
      yearAgo: before === null ? null : figureText(metric, before),
      period: yearToDate && !period.endsWith("-04-01") ? `April to ${month}` : month,
      source: PUBLISHERS.find((s) => s.metrics.includes(metric))!.source.name,
      href: "/before-results",
    };
  } };
}

/** A rate that is already "against a year earlier" (output growth or inflation). */
function officialRate(needs: "industry" | "prices", id: string, label: string, explains: string, read: (data: SignData) => { now: number; period: string } | null, href: string): Spec {
  return { needs, build: (data, today) => {
    const found = read(data);
    if (!found || !fresh(found.period, today)) return null;
    return {
      id, label, explains, value: signedPercent(found.now, 1),
      change: found.now, changeText: null, yearAgo: null,
      period: monthName(found.period), source: MOSPI, href,
    };
  } };
}

const output = (part: "sectors" | "uses" | "industries", name: string, label: string, explains: string): Spec =>
  officialRate("industry", `output:${name}`, label, explains, (d) => {
    const line = d.industry?.[part].find((l) => l.name === name);
    return line ? { now: line.now, period: d.industry!.period } : null;
  }, "/economy/industry");

const wholesale = (name: string, label: string, explains: string): Spec =>
  officialRate("prices", `wholesale:${name}`, label, explains, (d) => {
    const line = d.prices?.wholesale.groups.find((g) => g.name === name);
    return line ? { now: line.change, period: d.prices!.wholesale.period } : null;
  }, "/economy/inflation");

const retail = (name: string, label: string, explains: string): Spec =>
  officialRate("prices", `retail:${name}`, label, explains, (d) => {
    const line = d.prices?.divisions.find((g) => g.name === name);
    return line ? { now: line.now, period: d.prices!.period } : null;
  }, "/economy/inflation");

function commodity(symbol: string, label: string, explains: string): Spec {
  return { needs: "commodities", build: (data, today) => {
    const c = data.commodities?.find((x) => x.symbol === symbol);
    if (!c || !(c.last > 0) || !fresh(c.as_of, today, STALE_PRICE_DAYS)) return null;
    return {
      id: symbol, label, explains,
      value: `US$${c.last.toLocaleString("en-IN", { maximumFractionDigits: 2 })}${c.unit ? ` a ${c.unit}` : ""}`,
      change: c.year, changeText: onAYear(c.year), yearAgo: null,
      period: fullDay(c.as_of), source: "World futures market price", href: `/global-markets/commodities/${c.slug}`,
    };
  } };
}

const repoRate: Spec = { needs: "rates", build: (data, today) => {
  const rows = [...(data.rates ?? [])].sort((a, b) => a.effective_date.localeCompare(b.effective_date));
  const inForce = (day: string) => rows.filter((r) => r.effective_date <= day).at(-1);
  const now = inForce(today);
  if (!now) return null;
  const before = inForce(yearEarlier(today));
  const points = before ? Number(now.repo_rate) - Number(before.repo_rate) : null;
  return {
    id: "repo", label: "RBI repo rate", explains: "The rate at which the Reserve Bank lends to banks.",
    value: `${Number(now.repo_rate).toFixed(2)}%`,
    change: points,
    changeText: points === null ? null : points === 0 ? "Unchanged from a year earlier" : `${points > 0 ? "Up" : "Down"} ${Math.abs(points).toFixed(2)} points on a year earlier`,
    yearAgo: before ? `${Number(before.repo_rate).toFixed(2)}%` : null,
    period: `set on ${fullDay(now.effective_date)}`, source: "Reserve Bank of India", href: "/economy/rates",
  };
} };

function fundMonths(needs: "sip" | "fundAssets", label: string, explains: string): Spec {
  return { needs, build: (data, today) => {
    const found = latestAgainstYear(data[needs] ?? []);
    if (!found || !fresh(found.period, today)) return null;
    const change = growthOf(found.value, found.before);
    return {
      id: needs, label, explains, value: figureText("card_spend", found.value),
      change, changeText: onAYear(change), yearAgo: found.before === null ? null : figureText("card_spend", found.before),
      period: monthName(found.period), source: "Association of Mutual Funds in India", href: "/mutual-funds#mf-flows",
    };
  } };
}

const OUTPUT_OF = (what: string) => `Change on the same month a year earlier in the output of ${what}.`;
const PRICE_OF = (what: string) => `Change in wholesale prices of ${what} on the same month a year earlier.`;
const registered = (metric: Metric, label: string) => industryTotal(metric, label, "New vehicles registered to buyers in India that month.");

/** Sectors with no entry have no stored figure that is plainly about them. */
export const SECTOR_SIGNS: Record<string, Spec[]> = {
  Banking: [
    industryTotal("card_spend", "Credit card spending", "What customers paid with credit cards in the month, all issuers."),
    industryTotal("cards", "Credit cards in use", "Credit cards outstanding at the end of the month, all issuers."),
    repoRate,
  ],
  NBFC: [
    fundMonths("sip", "Money put in through SIPs", "Monthly instalments paid into mutual funds."),
    fundMonths("fundAssets", "Mutual fund assets", "Money managed by all mutual fund schemes at the month end."),
    repoRate,
  ],
  Insurance: [
    industryTotal("life_premium", "Life insurance new premium", "Premium on newly sold life policies, all insurers."),
    industryTotal("general_premium", "General insurance premium", "Premium on every general and health policy sold, all insurers."),
    industryTotal("general_health", "Health insurance premium", "Premium on health policies, all general and health insurers."),
  ],
  Auto: [
    registered("vehicles_car", "Cars registered"),
    registered("vehicles_two", "Two-wheelers registered"),
    registered("vehicles_cv", "Trucks and buses registered"),
    registered("vehicles_three", "Three-wheelers registered"),
    registered("vehicles_tractor", "Tractors registered"),
  ],
  Energy: [
    commodity("BZ=F", "Brent crude oil", "World price of a barrel of crude oil."),
    commodity("NG=F", "Natural gas (US)", "US futures price of natural gas."),
    output("sectors", "Electricity and gas supply", "Electricity and gas output", OUTPUT_OF("electricity and gas")),
    output("industries", "Coke and refined petroleum products", "Refinery output", OUTPUT_OF("coke and refined fuels")),
  ],
  Chemicals: [
    output("industries", "Chemicals and chemical products", "Chemicals output", OUTPUT_OF("chemicals")),
    wholesale("Chemicals and chemical products", "Wholesale chemical prices", PRICE_OF("chemicals")),
    commodity("BZ=F", "Brent crude oil", "World price of crude oil, the starting material for many chemicals."),
  ],
  Metals: [
    output("industries", "Basic metals", "Basic metals output", OUTPUT_OF("steel and other basic metals")),
    wholesale("Basic metals", "Wholesale metal prices", PRICE_OF("basic metals")),
    commodity("ALI=F", "Aluminium", "World price of aluminium."),
    commodity("HG=F", "Copper", "World price of copper."),
  ],
  Pharma: [
    output("industries", "Basic pharmaceutical products and pharmaceutical preparations", "Medicine output", OUTPUT_OF("medicines")),
    wholesale("Basic pharmaceutical products and pharmaceutical preparations", "Wholesale medicine prices", PRICE_OF("pharmaceuticals")),
  ],
  FMCG: [
    output("uses", "Consumer non-durables", "Everyday goods output", OUTPUT_OF("everyday consumer goods")),
    output("industries", "Food products", "Packaged food output", OUTPUT_OF("food products")),
    output("industries", "Beverages", "Beverage output", OUTPUT_OF("drinks")),
    retail("Food and beverages", "Food price inflation", "What households paid for food and drink, against a year earlier."),
  ],
  Consumer: [
    output("uses", "Consumer durables", "Consumer durables output", OUTPUT_OF("appliances and other long-lasting goods")),
    output("industries", "Textiles", "Textile output", OUTPUT_OF("textiles")),
    output("industries", "Wearing apparel", "Clothing output", OUTPUT_OF("clothing")),
    retail("Clothing and footwear", "Clothing price inflation", "What households paid for clothing and footwear, against a year earlier."),
  ],
  Infra: [
    output("uses", "Infrastructure and construction goods", "Construction goods output", OUTPUT_OF("construction materials")),
    output("uses", "Capital goods", "Capital goods output", OUTPUT_OF("machines and equipment used to make other things")),
    output("industries", "Other non-metallic mineral products", "Cement, glass and minerals output", OUTPUT_OF("cement, glass and other mineral products")),
    output("industries", "Electrical equipment", "Electrical equipment output", OUTPUT_OF("electrical equipment")),
  ],
};

export const signSources = (sector: string): Source[] => [...new Set((SECTOR_SIGNS[sector] ?? []).map((s) => s.needs))];

export const signsFor = (sector: string, data: SignData, today: string): Sign[] =>
  (SECTOR_SIGNS[sector] ?? []).flatMap((s) => s.build(data, today) ?? []);

// ---- Reading -----------------------------------------------------------------

type Answer = { data: unknown; error: { message: string } | null };
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
async function rows<T>(query: PromiseLike<unknown>): Promise<T[]> {
  const { data, error } = (await query) as Answer;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** A year and a few months of monthly rows: enough for the same month a year before. */
const MONTHS_READ = 16;

async function readSource(source: Source): Promise<SignData[Source]> {
  switch (source) {
    case "indicators":
      return rows<Indicator>(table("company_indicators").select("symbol,metric,points").eq("symbol", INDUSTRY));
    case "industry":
      return getReport("india-industry");
    case "prices":
      return getReport("india-prices");
    case "commodities": {
      const wanted = ["BZ=F", "NG=F", "ALI=F", "HG=F"];
      const found = await rows<{ symbol: string; slug: string; row: { last: number; year: number | null; unit?: string | null; as_of: string } | null }>(
        table("world_instruments").select("symbol,slug,row:stats->row").in("symbol", wanted));
      return found.flatMap((f) => (f.row ? [{ symbol: f.symbol, slug: f.slug, last: f.row.last, year: f.row.year, unit: f.row.unit ?? null, as_of: f.row.as_of }] : []));
    }
    case "rates":
      return rows<RateRow>(table("rbi_policy_rates").select("effective_date,repo_rate").not("repo_rate", "is", null).order("effective_date", { ascending: false }).limit(40));
    case "sip":
      return (await rows<{ month: string; contribution_cr: number | null }>(table("amfi_sip_monthly").select("month,contribution_cr").order("month", { ascending: false }).limit(MONTHS_READ)))
        .flatMap((r) => (r.contribution_cr === null ? [] : [{ month: r.month, value: Number(r.contribution_cr) }]));
    case "fundAssets":
      return (await rows<{ month: string; aum_cr: number | null }>(table("amfi_mf_monthly").select("month,aum_cr").eq("category", "Grand Total").order("month", { ascending: false }).limit(MONTHS_READ)))
        .flatMap((r) => (r.aum_cr === null ? [] : [{ month: r.month, value: Number(r.aum_cr) }]));
  }
}

/** A source that fails leaves its own signs out and no more. */
export async function loadSigns(sector: string, today: string): Promise<Sign[]> {
  const sources = signSources(sector);
  const found = await Promise.all(sources.map((s) => readSource(s).catch((e: unknown) => {
    console.warn(`Sector signs: ${s} could not be loaded`, e);
    return null;
  })));
  return signsFor(sector, Object.fromEntries(sources.map((s, i) => [s, found[i]])) as SignData, today);
}
