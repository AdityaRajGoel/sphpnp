/** What the SEC holds on a company, US or foreign, as the page shows it: a long record of accounts, and each filing in plain words. */
import { supabase } from "@/integrations/supabase/client";
import type { RecordYear } from "../../supabase/functions/_shared/sec-accounts";
import type { SecFiling } from "../../supabase/functions/_shared/sec-filings";
import type { NowAndBefore, ReportFacts } from "../../supabase/functions/_shared/sec-facts";
import type { PayYear } from "../../supabase/functions/_shared/sec-pay";
import type { SalesPart, SalesSplit } from "../../supabase/functions/_shared/sec-sales";
import type { Stake } from "../../supabase/functions/_shared/sec-stakes";

export type { NowAndBefore, RecordYear, ReportFacts, SalesPart, SalesSplit, SecFiling };
export type SecCompany = { cik: number; pay: PayYear[] | null; stakes: Stake[] | null; years: RecordYear[] | null; filings: SecFiling[] | null; sales: SalesSplit | null; facts: ReportFacts | null };

/** Null before the first run has reached the company. */
export async function getSecCompany(symbol: string): Promise<SecCompany | null> {
  const { data, error } = await supabase.from("sec_companies" as never).select("cik,years,filings,sales,facts,pay,stakes").eq("symbol", symbol).maybeSingle();
  if (error) throw new Error(error.message);
  return data as SecCompany | null;
}

const FORMS: Record<string, string> = {
  "10-K": "Yearly report", "20-F": "Yearly report", "40-F": "Yearly report", "10-Q": "Quarterly report", "8-K": "Company announcement", "6-K": "Company announcement",
  "DEF 14A": "Shareholder meeting papers", "S-1": "Share issue document", "F-1": "Share issue document", "S-4": "Merger or exchange offer document", "F-4": "Merger or exchange offer document",
  "SC TO-T": "Offer to buy the company's shares", "SCHEDULE 13D": "An investor holds more than 5% and may seek influence", "SC 13D": "An investor holds more than 5% and may seek influence",
};
/** The numbered items of an 8-K. 7.01, 8.01 and 9.01 only say "other news" or "papers attached". */
const ITEMS: Record<string, string> = {
  "1.01": "major agreement signed", "1.02": "major agreement ended", "1.03": "bankruptcy or receivership", "1.05": "cyber security incident",
  "2.01": "purchase or sale of a business completed", "2.02": "results announced", "2.03": "new borrowing", "2.04": "debt due early", "2.05": "restructuring costs", "2.06": "assets written down",
  "3.01": "stock exchange listing notice", "3.02": "shares sold privately", "3.03": "change to shareholders' rights", "4.01": "change of auditor", "4.02": "past accounts can no longer be relied on",
  "5.01": "change of control", "5.02": "change of director or senior officer", "5.03": "change to the company's rules", "5.07": "shareholder vote results",
};
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Results announced", "Quarterly report, amended". */
export function filingTitle({ form, items }: SecFiling): string {
  const base = form.replace(/\/A$/, "");
  const about = [...new Set(items.flatMap((i) => ITEMS[i] ?? []))];
  const title = about.length > 0 ? capital(about.join("; ")) : FORMS[base] ?? "Filing";
  return base === form ? title : `${title}, amended`;
}

export const yearlyLinks = (filings: readonly SecFiling[]): SecFiling[] => filings.filter((f) => FORMS[f.form] === "Yearly report");

/** Shares of less than half the revenue would say nothing about the whole company. */
const LEAST_COVERED = 0.5;
const SAME_FIGURE = 0.05;
const SAME_YEAR_MS = 10 * 86_400_000;
type Accounts = { currency: string | null; annual: readonly { end: string; revenue: number | null }[] };

/**
 * The split against the revenue in the accounts on the same page, for the same year. A bank's report
 * may split only its fees, and a brewer's may count excise duty: `revenue` is given when the two differ.
 */
export function salesFit(sales: SalesSplit, accounts: Accounts | null): { isShown: boolean; revenue: number | null } {
  const isSameYear = (end: string): boolean => Math.abs(Date.parse(end) - Date.parse(sales.end)) <= SAME_YEAR_MS;
  const revenue = accounts?.currency === sales.currency ? accounts.annual.find((year) => isSameYear(year.end))?.revenue : null;
  if (!revenue || revenue <= 0 || Math.abs(sales.total / revenue - 1) <= SAME_FIGURE) return { isShown: true, revenue: null };
  return { isShown: sales.total / revenue >= LEAST_COVERED, revenue };
}
