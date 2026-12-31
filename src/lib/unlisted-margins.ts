import type { StatementRow } from "../../supabase/functions/_shared/unlisted-profile";

type Value = number | null | undefined;

/** Change on the year before, in %. Null without both years, or from a base that was zero or negative. */
export function growthPct(now: Value, before: Value): number | null {
  if (now == null || before == null || before <= 0) return null;
  return (now / before - 1) * 100;
}

/** A figure as a share of revenue, in %. Null without revenue. */
export function shareOfRevenue(part: Value, revenue: Value): number | null {
  if (part == null || revenue == null || revenue <= 0) return null;
  return (part / revenue) * 100;
}

const REVENUE = /^(?:revenue from operations|net revenue|revenue|total revenue|net sales)$/i;
const EBITDA = /\bEBITDA\b/i;
const NET_PROFIT = /^(?:profit after tax|net profit|PAT)$/i;

const valuesOf = (rows: readonly StatementRow[], title: RegExp) => rows.find((r) => title.test(r.title.trim()))?.values ?? null;

/** Growth and margin rows (in %) from a profit and loss statement, newest year first; a row with no figure at all is left out. */
export function statementRatios(rows: readonly StatementRow[]): StatementRow[] {
  const revenue = valuesOf(rows, REVENUE);
  if (!revenue) return [];
  const ebitda = valuesOf(rows, EBITDA);
  const pat = valuesOf(rows, NET_PROFIT);
  const out: StatementRow[] = [
    { title: "Revenue growth", values: revenue.map((v, i) => growthPct(v, revenue[i + 1])) },
    { title: "EBITDA margin", values: revenue.map((v, i) => shareOfRevenue(ebitda?.[i], v)) },
    { title: "Net margin", values: revenue.map((v, i) => shareOfRevenue(pat?.[i], v)) },
  ];
  return out.filter((r) => r.values.some((v) => v !== null));
}

const SPELLING: ReadonlyArray<[RegExp, string]> = [
  [/\bbeofore\b/gi, "before"],
  [/\bcommision\b/gi, "commission"],
];

/** A statement row's name as filed text should read: no figures stuck to its end, no known misspelling. */
export function statementTitle(raw: string): string {
  const name = raw.replace(/(?:\s+-?\d[\d,]*\.?\d*){2,}\s*$/, "").trim() || raw;
  return SPELLING.reduce((s, [wrong, right]) => s.replace(wrong, right), name);
}

type Capital = { net_worth: Value; borrowings: Value; roe: Value; roce: Value };
/** A loss over a negative net worth divides to a handsome return (458.9% for a company that owed more than it owned). */
export const returnOnEquity = (y: Capital): number | null => (typeof y.net_worth === "number" && y.net_worth <= 0 ? null : y.roe ?? null);
export const returnOnCapital = (y: Capital): number | null => (typeof y.net_worth === "number" && y.net_worth + (y.borrowings ?? 0) <= 0 ? null : y.roce ?? null);
