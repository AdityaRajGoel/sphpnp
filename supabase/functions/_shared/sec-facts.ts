/**
 * What a yearly report to the US regulator says beyond its accounts: work contracted and not yet
 * done, the customers that make up a tenth of sales or more, research, shares bought back, the debt
 * that falls due year by year, and the rate of tax. Foreign companies may tag by the international
 * rules instead. Read from the data that sync-sec already fetches for the sales split. Pure.
 */
import { memberName } from "./sec-sales.ts";

export interface NowAndBefore { value: number; before: number | null }
/** Percent of the year's sales. */
export interface MajorCustomer { name: string; share: number; before: number | null }
/** Amounts in `currency`. `debt`: due within a year, in each of the next four, and after that. */
export interface ReportFacts { end: string; currency: string; contracted: NowAndBefore | null; research: NowAndBefore | null; buybacks: NowAndBefore | null; customers: MajorCustomer[]; debt: (number | null)[] | null; tax: NowAndBefore | null }

const CONTRACTED = "RevenueRemainingPerformanceObligation";
const CONCENTRATION = ["ConcentrationRiskPercentage1", "ConcentrationRiskPercentage"];
const DEBT = ["InNextTwelveMonths", "InYearTwo", "InYearThree", "InYearFour", "InYearFive", "AfterYearFive"].map((part) => `LongTermDebtMaturitiesRepaymentsOfPrincipal${part}`);
/** The name under US rules, then under international ones. */
const TAX = ["EffectiveIncomeTaxRateContinuingOperations", "AverageEffectiveTaxRate"], RESEARCH = ["ResearchAndDevelopmentExpense"], BUYBACKS = ["PaymentsForRepurchaseOfCommonStock", "PaymentsToAcquireOrRedeemEntitysShares"];
const TAGS = [CONTRACTED, ...CONCENTRATION, ...DEBT, ...TAX, ...RESEARCH, ...BUYBACKS];

const CUSTOMER_AXIS = "srt:MajorCustomersAxis", BASIS_AXIS = "us-gaap:ConcentrationRiskByBenchmarkAxis", RISK_AXIS = "us-gaap:ConcentrationRiskByTypeAxis";
/** What a share must be a share of. "Receivables" or "one segment's sales" would read as something it is not. */
const OF_SALES = /^us-gaap:(?:Sales(?:Revenue\w*)?Member|RevenueFromContractWithCustomer\w*Member|Revenue\w*BenchmarkMember)$/;
const BY_CUSTOMER = ["us-gaap:CustomerConcentrationRiskMember", "us-gaap:GovernmentContractsConcentrationRiskMember"];
/** The rules ask for every customer from a tenth of sales up; a smaller one is only said in passing. */
const SMALLEST_SHARE = 10, MOST_CUSTOMERS = 8;
const YEAR_DAYS = [350, 380] as const, NEAR_DAYS = 8, DAY_MS = 86_400_000;
const FEWEST_DEBT_YEARS = 5;

interface Fact { tag: string; value: number; unit: string | null; start: string | null; end: string; dims: [axis: string, member: string][] }

function factsIn(xml: string): Fact[] {
  const contexts = new Map<string, Pick<Fact, "start" | "end" | "dims">>();
  for (const [, id, body] of xml.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const day = (name: string): string | null => new RegExp(`<(?:xbrli:)?${name}>\\s*(\\d{4}-\\d{2}-\\d{2})`).exec(body)?.[1] ?? null;
    const end = day("endDate") ?? day("instant");
    if (!end || body.includes("typedMember")) continue;
    contexts.set(id, { start: day("startDate"), end, dims: [...body.matchAll(/<(?:xbrldi:)?explicitMember\b[^>]*\bdimension="([^"]+)"[^>]*>\s*([^<\s]+)/g)].map((m): [string, string] => [m[1], m[2]]) });
  }
  const units = new Map([...xml.matchAll(/<(?:xbrli:)?unit\b[^>]*\bid="([^"]+)"[^>]*>\s*<(?:xbrli:)?measure>\s*iso4217:([A-Z]{3})\s*</g)].map((m) => [m[1], m[2]]));
  return [...xml.matchAll(new RegExp(`<(?:us-gaap|ifrs-full):(${TAGS.join("|")})\\b([^>]*)>\\s*(-?[\\d.]+)\\s*</`, "g"))].flatMap(([, tag, attributes, text]): Fact[] => {
    const attribute = (name: string): string => new RegExp(`\\b${name}="([^"]+)"`).exec(attributes)?.[1] ?? "";
    const context = contexts.get(attribute("contextRef")), value = Number(text);
    return context && Number.isFinite(value) ? [{ ...context, tag, value, unit: units.get(attribute("unitRef")) ?? null }] : [];
  });
}

const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const isYear = ({ start, end }: Fact): boolean => { const days = start ? daysBetween(start, end) : 0; return days >= YEAR_DAYS[0] && days <= YEAR_DAYS[1]; };
/** A year earlier, give or take a week for years of 52 weeks. */
const isYearBefore = (day: string, end: string): boolean => Math.abs(daysBetween(day, end) - 365) <= NEAR_DAYS;
const round = (n: number, digits: number): number => Number(n.toFixed(digits));

/** A figure for the whole company at the year's end; null when the report gives two different ones. */
function whole(facts: readonly Fact[], tag: string, when: (f: Fact) => boolean): number | null {
  const values = new Set(facts.filter((f) => f.tag === tag && f.dims.length === 0 && when(f)).map((f) => f.value));
  return values.size === 1 ? [...values][0] : null;
}

function majorCustomers(facts: readonly Fact[], end: string, labels: unknown): MajorCustomer[] {
  const shares = facts.filter((f) => CONCENTRATION.includes(f.tag) && isYear(f) && f.dims.length >= 2 && f.dims.length <= 3).flatMap((f) => {
    const dims = new Map(f.dims), member = dims.get(CUSTOMER_AXIS), risk = dims.get(RISK_AXIS);
    const known = f.dims.every(([axis]) => axis === CUSTOMER_AXIS || axis === BASIS_AXIS || axis === RISK_AXIS);
    const byCustomer = !risk || risk === member || BY_CUSTOMER.includes(risk);
    return member && known && byCustomer && OF_SALES.test(dims.get(BASIS_AXIS) ?? "") ? [{ member, end: f.end, share: round(f.value * 100, 1) }] : [];
  });
  return shares.filter((s) => s.end === end && s.share >= SMALLEST_SHARE && s.share <= 100).flatMap((s): MajorCustomer[] => {
    const name = memberName(s.member, labels);
    return name ? [{ name, share: s.share, before: shares.find((o) => o.member === s.member && isYearBefore(o.end, end))?.share ?? null }] : [];
  }).filter((c, i, all) => all.findIndex((o) => o.name === c.name) === i).sort((a, b) => b.share - a.share).slice(0, MOST_CUSTOMERS);
}

/** The currency most of its figures are in. Some add one year in US dollars for convenience. */
function currencyOf(facts: readonly Fact[]): string | null {
  const counts = new Map<string, number>();
  for (const { unit } of facts) if (unit) counts.set(unit, (counts.get(unit) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** The last day of the year the report is for, as its own cover gives it. */
const yearEnd = (xml: string): string | null => /<dei:DocumentPeriodEndDate\b[^>]*>\s*(\d{4}-\d{2}-\d{2})/.exec(xml)?.[1] ?? null;

export function reportFacts(xml: string, labels: unknown): ReportFacts | null {
  const end = yearEnd(xml);
  if (!end) return null;
  const all = factsIn(xml), currency = currencyOf(all);
  const facts = all.filter((f) => f.unit === null || f.unit === currency);
  const pair = (tags: readonly string[], fits: (f: Fact) => boolean, scale = (n: number) => n): NowAndBefore | null => {
    for (const tag of tags) {
      const value = whole(facts, tag, (f) => fits(f) && f.end === end), before = whole(facts, tag, (f) => fits(f) && isYearBefore(f.end, end));
      if (value !== null) return { value: scale(value), before: before === null ? null : scale(before) };
    }
    return null;
  };
  const spent = (f: Fact): boolean => isYear(f) && f.value > 0;
  const contracted = pair([CONTRACTED], (f) => f.start === null && f.value > 0), tax = pair(TAX, isYear, (n) => round(n * 100, 1));
  const research = pair(RESEARCH, spent), buybacks = pair(BUYBACKS, spent);
  const due = DEBT.map((tag) => whole(facts, tag, (f) => f.start === null && f.end === end && f.value >= 0));
  const debt = due.slice(0, FEWEST_DEBT_YEARS).every((d) => d !== null) && due.some((d) => d) ? due : null;
  const customers = majorCustomers(facts, end, labels);
  if (!contracted && !research && !buybacks && !debt && !tax && customers.length === 0) return null;
  return { end, currency: currency ?? "USD", contracted, research, buybacks, customers, debt, tax };
}
