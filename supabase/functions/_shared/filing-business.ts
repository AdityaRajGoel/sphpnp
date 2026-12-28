/**
 * What a company does, who it sells to, who it buys from and which companies it holds, from the
 * first pages of its yearly sustainability report (SEBI's BRSR format). Amounts are filed in
 * mixed units (some in crore, some in rupees), so only shares of a total are read.
 */
import { clip, decodeFact, factGroups, rowsOf, toNumber, toPercent, type Fact } from "./xbrl-facts.ts";

/** This year and the year before; either may be missing, never both. */
export type YearPair = [number | null, number | null];
export type HoldingRole = "parent" | "subsidiary" | "associate" | "joint_venture";
export type Holding = { name: string; role: HoldingRole | null; pct: number | null };
export type Business = {
  activities: { name: string; detail: string | null; pct: number | null }[];
  /** "A brief on types of customers", one paragraph a line. */
  customers: string | null;
  buying: {
    small_producers_pct: YearPair | null;
    india_pct: YearPair | null;
    /** Bought through trading houses, and how many. */
    traders_pct: YearPair | null;
    traders: YearPair | null;
    group_pct: YearPair | null;
    /** Average days taken to pay suppliers. */
    payable_days: YearPair | null;
  };
  selling: {
    dealers_pct: YearPair | null;
    dealers: YearPair | null;
    top_dealers_pct: YearPair | null;
    group_pct: YearPair | null;
  };
  /** Share of the company's investments that sits in its own group. */
  group_investments_pct: YearPair | null;
  holdings: Holding[];
};

const CUSTOMERS = "ABriefOnTypesOfCustomersExplanatoryTextBlock";
const HOLDING_NAME = "NameOfTheHoldingOrSubsidiaryAssociateCompaniesOrJointVentures";
const SHARES = {
  small_producers: "PercentageOfDirectlySourcedFromMSMEsOrSmallProducers",
  // The form asks for "directly from within India" since 2023; the fact kept the older question's name.
  india: "PercentageOfSourcedDirectlyFromWithinTheDistrictAndNeighbouringDistricts",
  traders: "PercentageOfPurchasesFromTradingHousesInTotalPurchasesForConcentrationOfPurchases",
  bought_from_group: "PercentageOfPurchasesFromRelatedPartiesInTotalPurchasesForShareOfRelatedPartyTransactions",
  dealers: "PercentageOfSalesToDealersOrDistributorsInTotalSales",
  top_dealers: "PercentageOfSalesToTopTenDealersOrDistributorsInTotalSalesToDealersOrDistributors",
  sold_to_group: "PercentageOfSalesToRelatedPartiesInTotalSalesForShareOfRelatedPartyTransactions",
  group_investments: "PercentageOfInvestmentsInRelatedPartiesInTotalInvestments",
} as const;
const TRADERS = "NumberOfTradingHousesWherePurchasesAreMade";
const DEALERS = "NumberOfDealersOrDistributorsToWhomSalesAreMade";
const PAYABLE = "NumberOfDaysOfAccountsPayable";

export const BUSINESS_FACTS: ReadonlySet<string> = new Set<string>([
  "DescriptionOfMainActivity", "DescriptionOfBusinessActivity", "PercentageOfTotalTurnoverForBusinessActivities",
  HOLDING_NAME, "CategoryOfCompany", "PercentageOfSharesHeldByListedEntity",
  TRADERS, DEALERS, PAYABLE, ...Object.values(SHARES),
]);

const MAX_ACTIVITIES = 12;
/** Reliance files 292. */
const MAX_HOLDINGS = 400;
const MAX_CUSTOMER_TEXT = 2_000;
const MAX_PAYABLE_DAYS = 1_000;
const NOTHING_SAID = /^(?:n\.?\s?a\.?|nil|none|not applicable|-+)$/i;

const pair = (now: number | null, before: number | null): YearPair | null => (now || before ? [now, before] : null);

function role(category: string | undefined): HoldingRole | null {
  if (!category) return null;
  if (/joint/i.test(category)) return "joint_venture";
  if (/associate/i.test(category)) return "associate";
  if (/subsidiary/i.test(category)) return "subsidiary";
  return /holding/i.test(category) ? "parent" : null;
}

/** Paragraphs survive here: facts elsewhere are one line. */
function customers(xml: string): string | null {
  const raw = new RegExp(`<[\\w-]+:${CUSTOMERS}\\s[^>]*>([^<]*)<`).exec(xml)?.[1];
  if (!raw) return null;
  const lines = raw
    .replace(/&(?:amp;)*lt;\/?(?:p|br|li|div|tr)\b.*?&(?:amp;)*gt;/gi, "\n")
    .split(/\r?\n|&#(?:10|13|x[aAdD]);/)
    .map((line) => decodeFact(line).replace(/:(?=[A-Za-z])/g, ": "))
    .filter((line) => line !== "" && !NOTHING_SAID.test(line));
  const text = joinWrapped(lines).join("\n");
  return text === "" ? null : clipLines(text, MAX_CUSTOMER_TEXT);
}

/** A report pasted from a PDF breaks sentences mid-line: the next line starts in lower case. */
const joinWrapped = (lines: string[]): string[] =>
  lines.reduce<string[]>((out, line) => (out.length > 0 && /^[a-z(]/.test(line) && !/[.:;]$/.test(out[out.length - 1])
    ? [...out.slice(0, -1), `${out[out.length - 1]} ${line}`] : [...out, line]), []);

function clipLines(text: string, max: number): string {
  if (text.length <= max) return text;
  const lines = text.split("\n");
  const kept = lines.reduce<string[]>((out, line) => (out.join("\n").length + line.length < max ? [...out, line] : out), []);
  return kept.length > 0 ? kept.join("\n") : clip(text, max);
}

export function parseBusiness(xml: string, facts: Fact[]): Business {
  const groups = factGroups(facts);
  const index = new Map(facts.map((f) => [`${f.name}|${f.context}`, f.value]));
  const years = (name: string, read: (value: string | undefined) => number | null): YearPair | null =>
    pair(read(index.get(`${name}|DCYMain`)), read(index.get(`${name}|DPYMain`)));
  const share = (name: string) => years(name, (v) => toPercent(toNumber(v)));
  const count = (name: string) => years(name, toNumber);
  // Filed as an ISO duration, "P61D".
  const days = years(PAYABLE, (v) => {
    const n = toNumber(/^P(\d+)D/.exec(v ?? "")?.[1] ?? v);
    return n !== null && n >= 0 && n <= MAX_PAYABLE_DAYS ? n : null;
  });

  return {
    activities: rowsOf(groups, "BusinessActivities").slice(0, MAX_ACTIVITIES).flatMap((row) => {
      const main = row.get("DescriptionOfMainActivity") ?? null;
      const own = row.get("DescriptionOfBusinessActivity") ?? null;
      // One column names the trade, the other the business; filers swap them, and the shorter one is the name.
      const [name, detail] = !own ? [main, null] : !main ? [own, null] : own.length <= 60 ? [own, main] : [main, own];
      const said = detail && detail.toLowerCase() !== name?.toLowerCase() ? clip(detail, 400) : null;
      return name ? [{ name: clip(name, 140), detail: said, pct: toPercent(toNumber(row.get("PercentageOfTotalTurnoverForBusinessActivities"))) }] : [];
    }),
    customers: customers(xml),
    buying: {
      small_producers_pct: share(SHARES.small_producers), india_pct: share(SHARES.india),
      traders_pct: share(SHARES.traders), traders: count(TRADERS),
      group_pct: share(SHARES.bought_from_group), payable_days: days,
    },
    selling: {
      dealers_pct: share(SHARES.dealers), dealers: count(DEALERS),
      top_dealers_pct: share(SHARES.top_dealers), group_pct: share(SHARES.sold_to_group),
    },
    group_investments_pct: share(SHARES.group_investments),
    holdings: rowsOf(groups, "HoldingSubsidiaryAssociateCompaniesAndJointVentures").slice(0, MAX_HOLDINGS).flatMap((row): Holding[] => {
      const name = row.get(HOLDING_NAME);
      return name && !NOTHING_SAID.test(name) ? [{ name: clip(name, 140), role: role(row.get("CategoryOfCompany")), pct: toPercent(toNumber(row.get("PercentageOfSharesHeldByListedEntity"))) || null }] : [];
    }),
  };
}
