// New shares sold to large investors, from NSE's further-issues lists:
// corporate-further-issues-qip and corporate-further-issues-pref. The two lists
// name the same things differently. Pure: sync-nse-extras does the I/O.

import { nseDate } from "./nse-disclosures.ts";

export type IssueKind = "qip" | "preferential";

export type ShareIssue = {
  kind: IssueKind;
  app_id: string;
  symbol: string;
  company: string | null;
  allotted_on: string;
  listed_on: string | null;
  submitted_on: string | null;
  shares: number | null;
  price: number | null;
  amount: number | null;
  buyers: number | null;
  revised: boolean;
  filing_url: string | null;
};

export type StoredIssue = { kind: string; app_id: string; symbol: string; allotted_on: string; listed_on: string | null; shares: number | null; price: number | null };

/** Filers type the amount by hand; beyond this it is not the figure it claims to be. */
const AMOUNT_TOLERANCE = 0.02;

const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : null);
const positive = (v: unknown) => {
  const n = Number(str(v)?.replace(/,/g, "") ?? NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function amountOf(raw: unknown, shares: number | null, price: number | null): number | null {
  const amount = positive(raw);
  if (amount === null || shares === null || price === null) return null;
  return Math.abs(amount - shares * price) > AMOUNT_TOLERANCE * shares * price ? null : amount;
}

function issueOf(r: Record<string, unknown>, kind: IssueKind): ShareIssue | null {
  const app_id = str(r.appId);
  const symbol = str(r.nsesymbol ?? r.nseSymbol);
  const allotted_on = nseDate(r.dtOfAllotmentOfShares ?? r.dateOfAllotmentOfShares);
  if (!app_id || !symbol || !allotted_on) return null;
  const shares = positive(r.noOfSharesAllotted ?? r.totalNumOfSharesAllotted);
  const price = positive(r.issPricePerUnit ?? r.offerPricePerSecurity);
  const url = str(r.xmlFileName);
  return {
    kind, app_id, symbol, allotted_on, shares, price,
    company: str(r.companyName ?? r.nameOfTheCompany),
    listed_on: nseDate(r.dateOfListing),
    submitted_on: nseDate(r.dateOfSubmission),
    amount: amountOf(r.finalAmountOfIssueSize ?? r.amountRaised, shares, price),
    buyers: positive(r.noOfAllottees),
    revised: /^(y|true|revis)/i.test(str(r.revisedFlag) ?? ""),
    filing_url: url && /^https:\/\/nsearchives\.nseindia\.(com|in)\//.test(url) ? url : null,
  };
}

type Same = Pick<StoredIssue, "kind" | "app_id" | "symbol" | "allotted_on" | "shares" | "price">;
const identity = (r: Same) => `${r.kind}|${r.symbol}|${r.allotted_on}|${r.shares}|${r.price}`;
const appKey = (r: { kind: string; app_id: string }) => `${r.kind}|${r.app_id}`;

/**
 * The one earlier filing a revision corrects: of the same day, with the same number of shares or, failing
 * that, the same price. A company may allot several issues on one day, so when more than one fits, none is.
 */
function correctedBy(revision: ShareIssue, filings: readonly Same[]): string | null {
  if (!revision.revised) return null;
  const earlier = filings.filter((r) => r.kind === revision.kind && r.symbol === revision.symbol && r.allotted_on === revision.allotted_on && Number(r.app_id) < Number(revision.app_id));
  const sameShares = earlier.filter((r) => r.shares === revision.shares);
  const fits = sameShares.length > 0 ? sameShares : earlier.filter((r) => r.price === revision.price);
  return fits.length === 1 ? appKey(fits[0]) : null;
}

/** The better of two filings of one issue: listed over not, then the later application. */
const better = (a: ShareIssue, b: ShareIssue) =>
  Boolean(a.listed_on) !== Boolean(b.listed_on) ? Boolean(a.listed_on) : Number(a.app_id) > Number(b.app_id);

export function parseShareIssues(raw: unknown, kind: IssueKind): ShareIssue[] {
  const data = (raw as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error(`NSE's ${kind} list has no rows field`);
  const issues = data.flatMap((row) => (row && typeof row === "object" ? issueOf(row as Record<string, unknown>, kind) ?? [] : []));
  const byIssue = new Map<string, ShareIssue>();
  for (const issue of issues) {
    const held = byIssue.get(identity(issue));
    if (!held || better(issue, held)) byIssue.set(identity(issue), issue);
  }
  // Looked for among every filing, repeats included: a repeat may be the one corrected.
  const corrected = new Set(issues.map((r) => correctedBy(r, issues)));
  // One row an application: a second would make the database refuse the whole list.
  return [...new Map([...byIssue.values()].filter((r) => !corrected.has(appKey(r))).map((r) => [appKey(r), r])).values()];
}

/**
 * What to write and what to remove, given what is stored: a second filing of an issue takes the first one's
 * place, unless only the stored one says when the shares were listed.
 */
export function settleIssues(stored: readonly StoredIssue[], incoming: readonly ShareIssue[]): { write: ShareIssue[]; remove: { kind: string; app_id: string }[] } {
  const listed = new Map(stored.filter((r) => r.listed_on).map((r) => [identity(r), r.app_id]));
  const write = incoming.filter((r) => r.listed_on || !listed.has(identity(r)) || listed.get(identity(r)) === r.app_id);
  const kept = new Set(write.map(appKey)), same = new Set(write.map(identity)), held = new Set(stored.map(appKey));
  // A revision stored before has done its work; looking again could take the next issue of that day.
  const corrected = new Set(write.filter((r) => !held.has(appKey(r))).map((r) => correctedBy(r, stored)));
  const remove = stored.filter((r) => !kept.has(appKey(r)) && (same.has(identity(r)) || corrected.has(appKey(r))));
  return { write, remove: remove.map(({ kind, app_id }) => ({ kind, app_id })) };
}
