import { supabase } from "@/integrations/supabase/client";

/**
 * Three NSE data sets on the stock page: who owns the company in full, shares bought with borrowed
 * money, and new shares sold to large investors. Shapes mirror
 * supabase/functions/_shared/{nse-disclosures,nse-margin-funding,nse-share-issues}.ts.
 */

export type HolderGroup = { key: string; pct: number; holders: number };
export type Holders = {
  quarter_end: string;
  shares: number | null;
  holders: number;
  public_holders: number | null;
  public_pct: number | null;
  groups: HolderGroup[] | null;
  named: { name: string; group: string; pct: number }[];
  foreign: { date: string; held_pct: number; limit_pct: number }[];
};

export type FundingDay = { as_of: string; shares: number; amount: number };
/** `shareCountChanged`: the newest day a split or bonus took effect; share counts either side of it do not compare. */
export type MarginFunding = { days: FundingDay[]; marketAmount: number; shareCountChanged: string | null };

export type ShareIssue = {
  kind: "qip" | "preferential";
  app_id: string;
  allotted_on: string;
  listed_on: string | null;
  shares: number | null;
  price: number | null;
  amount: number | null;
  buyers: number | null;
  filing_url: string | null;
};

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const DAY_MS = 86_400_000;

/** The newest filing that has been read in full; a newer one not yet read does not hide it. */
export async function loadHolders(symbol: string): Promise<Holders | null> {
  const { data, error } = await table("nse_shareholding_filings").select("quarter_end,detail")
    .eq("symbol", symbol).not("detail->holders", "is", null).order("quarter_end", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const row = (data ?? [])[0] as unknown as { quarter_end: string; detail: Omit<Holders, "quarter_end"> } | undefined;
  return row ? { ...row.detail, quarter_end: row.quarter_end } : null;
}

/** Null when the stock is not in the exchange's latest file: an older figure would pass for today's. */
export async function loadMarginFunding(symbol: string): Promise<MarginFunding | null> {
  const [days, market, changes] = await Promise.all([
    table("nse_margin_funding").select("as_of,shares,amount").eq("symbol", symbol).order("as_of", { ascending: false }).limit(100),
    table("nse_margin_funding_totals").select("as_of,closing").order("as_of", { ascending: false }).limit(1),
    table("fundamentals_corporate_actions").select("ex_date").eq("symbol", symbol).in("action_type", ["split", "bonus"]).order("ex_date", { ascending: false }).limit(10),
  ]);
  const failure = days.error || market.error || changes.error;
  if (failure) throw new Error(failure.message);
  const rows = (days.data ?? []) as unknown as FundingDay[];
  const total = (market.data ?? [])[0] as unknown as { as_of: string; closing: number } | undefined;
  if (!rows[0] || !total || rows[0].as_of !== total.as_of) return null;
  const changed = ((changes.data ?? []) as unknown as { ex_date: string }[]).find((a) => a.ex_date <= total.as_of);
  return { days: rows, marketAmount: total.closing, shareCountChanged: changed?.ex_date ?? null };
}

export async function loadShareIssues(symbol: string): Promise<ShareIssue[]> {
  const { data, error } = await table("nse_share_issues")
    .select("kind,app_id,allotted_on,listed_on,shares,price,amount,buyers,filing_url")
    .eq("symbol", symbol).order("allotted_on", { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ShareIssue[];
}

/** How far before the target day the comparison may reach, for holidays and a missed file. */
const REACH_DAYS = 7;

/**
 * The change in shares funded since `back` days before the newest day, as a percentage.
 * Null until the history reaches that far, or when a split or bonus fell in between. `days` is newest first.
 */
export function fundingChange(days: FundingDay[], back: number, shareCountChanged: string | null = null): { since: string; pct: number } | null {
  const [latest] = days;
  if (!latest) return null;
  const target = Date.parse(latest.as_of) - back * DAY_MS;
  const then = days.find((d) => Date.parse(d.as_of) <= target);
  if (!then || Date.parse(then.as_of) < target - REACH_DAYS * DAY_MS || then.shares <= 0) return null;
  if (shareCountChanged && shareCountChanged > then.as_of) return null;
  return { since: then.as_of, pct: ((latest.shares - then.shares) / then.shares) * 100 };
}

const GROUP_LABELS: Record<string, string> = {
  MutualFundsOrUTI: "Mutual funds",
  VentureCapitalFunds: "Venture capital funds",
  AlternativeInvestmentFunds: "Alternative investment funds",
  Banks: "Banks",
  InsuranceCompanies: "Insurance companies",
  ProvidentFundsOrPensionFunds: "Provident and pension funds",
  AssetReconstructionCompanies: "Asset reconstruction companies",
  SovereignWealthFundsDomestic: "Indian sovereign wealth funds",
  NBFCsRegisteredWithRBI: "Non-bank finance companies",
  OtherFinancialInstitutions: "Other financial institutions",
  OtherInstitutionsDomestic: "Other Indian institutions",
  ForeignDirectInvestment: "Foreign direct investment",
  ForeignVentureCapitalInvestors: "Foreign venture capital",
  SovereignWealthFundsForeign: "Foreign sovereign wealth funds",
  InstitutionsForeignPortfolioInvestorCategoryOne: "Foreign portfolio investors, category 1",
  InstitutionsForeignPortfolioInvestorCategoryTwo: "Foreign portfolio investors, category 2",
  OverseasDepositories: "Overseas depositories",
  OtherInstitutionsForeign: "Other foreign institutions",
  Governments: "Central and state governments",
  AssociateCompaniesOrSubsidiaries: "Associates and subsidiaries",
  DirectorsAndDirectorsRelatives: "Directors and their relatives",
  KeyManagerialPersonnel: "Key managers",
  RelativesOfPromotersOtherThanPromoterGroup: "Promoters' relatives outside the group",
  InvestorEducationAndProtectionFund: "Government's unclaimed-shares fund (IEPF)",
  ResidentIndividualShareholdersHoldingNominalShareCapitalUpToRsTwoLakh: "Individuals, up to ₹2 lakh of face value",
  ResidentIndividualShareholdersHoldingNominalShareCapitalInExcessOfRsTwoLakh: "Individuals, above ₹2 lakh of face value",
  NonResidentIndians: "Non-resident Indians",
  ForeignNationals: "Foreign nationals",
  ForeignCompanies: "Foreign companies",
  BodiesCorporate: "Companies (bodies corporate)",
  OtherNonInstitutions: "Others",
};

export const groupLabel = (key: string) => GROUP_LABELS[key] ?? key;
