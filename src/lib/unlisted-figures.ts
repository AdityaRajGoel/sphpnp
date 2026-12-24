import type { UnlistedCompany } from "@/lib/unlisted";
import type { CompanyDetails } from "../../supabase/functions/_shared/unlisted-company";

export interface UnlistedFigures {
  /** ₹ crore, from the indicative price and the share count. */
  marketCapCr: number | null;
  /** Indicative price over the latest year's EPS; null for a loss or no EPS. */
  pe: number | null;
  high52: number | null;
  low52: number | null;
  /** Indicative price times the lot. */
  minInvestment: number | null;
}

const RUPEES_PER_CRORE = 1e7;
const YEAR_MS = 365 * 24 * 3_600_000;

/** Figures derived for an unlisted company page; each is null when an input is missing, never a guess. */
export function unlistedFigures(company: UnlistedCompany, details: Pick<CompanyDetails, "shares_outstanding" | "price_series" | "financials"> | null): UnlistedFigures {
  const price = company.indicative?.price ?? null;
  const shares = details?.shares_outstanding ?? null;
  const eps = details?.financials[0]?.eps ?? null;
  const series = details?.price_series ?? [];
  const latest = series.length ? Date.parse(series[series.length - 1][0]) : NaN;
  const lastYear = series.filter(([d]) => latest - Date.parse(d) <= YEAR_MS).map(([, v]) => v);
  return {
    marketCapCr: price !== null && shares ? Math.round((price * shares) / RUPEES_PER_CRORE) : null,
    pe: price !== null && eps !== null && eps > 0 ? Math.round((price / eps) * 100) / 100 : null,
    high52: lastYear.length ? Math.max(...lastYear) : null,
    low52: lastYear.length ? Math.min(...lastYear) : null,
    minInvestment: price !== null && company.lotSize ? Math.round(price * company.lotSize) : null,
  };
}

/**
 * Return on equity and debt to equity for the latest year in the accounts, falling back to the
 * directory's own figures. Neither means anything once losses have used up the net worth: a
 * directory showed one such company's ROE as 458.9% from an earlier year (Dec 2026).
 */
export function returnRatios(
  financials: CompanyDetails["financials"],
  facts: { roe: number | null; debt_to_equity: number | null } | null,
): { roe: number | null; debtToEquity: number | null } {
  const latest = financials[0];
  const netWorth = latest?.net_worth ?? null;
  if (netWorth !== null && netWorth <= 0) return { roe: null, debtToEquity: null };
  const borrowings = latest?.borrowings ?? null;
  return {
    // The sources write 0 for "not available": 0.0% ROE beside -98% in the accounts, or 0.00 debt to equity for a lender.
    roe: latest?.roe || facts?.roe || null,
    debtToEquity: netWorth !== null && borrowings ? borrowings / netWorth : facts?.debt_to_equity || null,
  };
}
