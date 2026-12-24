import type { Ipo } from "@/lib/ipo";

/** How many earlier issues on the same board an issue is set against, and the fewest that make a middle worth showing. */
const PEERS = 30;
const MIN_KNOWN = 5;

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The part of the issue that is existing holders selling, percent. */
const offerForSale = (i: Ipo): number | null => {
  if (i.fresh_issue_crore === null && i.ofs_crore === null) return null;
  const [fresh, ofs] = [i.fresh_issue_crore ?? 0, i.ofs_crore ?? 0];
  return fresh + ofs > 0 ? (ofs / (fresh + ofs)) * 100 : null;
};

export type MetricUnit = "crore" | "times" | "percent" | "change";
const METRICS: ReadonlyArray<{ label: string; unit: MetricUnit; of: (i: Ipo) => number | null }> = [
  { label: "Issue size", unit: "crore", of: (i) => i.issue_size_crore },
  { label: "Sold by existing holders", unit: "percent", of: offerForSale },
  { label: "Promoter holding after the issue", unit: "percent", of: (i) => i.promoter_holding_post },
  { label: "Total subscription", unit: "times", of: (i) => i.subscription_total },
  { label: "Institutions (QIB)", unit: "times", of: (i) => i.subscription_qib },
  { label: "Retail investors", unit: "times", of: (i) => i.subscription_retail },
  { label: "First-day close against issue price", unit: "change", of: (i) => i.listing_day_close_gain_pct ?? null },
];

export type Comparison = { label: string; unit: MetricUnit; own: number; middle: number; low: number; high: number; known: number };
export type BoardComparison = { peers: number; rows: Comparison[] };

/** This issue against the issues that opened just before it on the same board. */
export function compareWithBoard(ipo: Ipo, all: readonly Ipo[]): BoardComparison | null {
  const peers = all
    .filter((i) => i.slug !== ipo.slug && i.board === ipo.board && i.open_date !== null && (ipo.open_date === null || i.open_date <= ipo.open_date))
    .sort((a, b) => (b.open_date ?? "").localeCompare(a.open_date ?? "")).slice(0, PEERS);
  const rows = METRICS.flatMap(({ label, unit, of }): Comparison[] => {
    const own = of(ipo);
    const values = peers.map(of).filter((v): v is number => v !== null);
    const middle = median(values);
    if (own === null || middle === null || values.length < MIN_KNOWN) return [];
    return [{ label, unit, own, middle, low: Math.min(...values), high: Math.max(...values), known: values.length }];
  });
  return rows.length >= 2 ? { peers: peers.length, rows } : null;
}

/** "Kotak Mahindra Capital Co.Ltd." and "Kotak Mahindra Capital Company Limited" are one manager. */
export const managerKey = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(?:pvt|private|ltd|limited|co|company|llp)\b/g, " ").replace(/\s+/g, " ").trim();

export type ManagerRecord = { name: string; issues: Ipo[] };

/** Each lead manager's other issues that have listed, latest first. Managers without one are left out. */
export function managerRecords(ipo: Ipo, all: readonly Ipo[]): ManagerRecord[] {
  const listed = all.filter((i) => i.slug !== ipo.slug && i.status === "listed" && i.listing_date !== null && i.listing_day_close_gain_pct != null)
    .sort((a, b) => (b.listing_date ?? "").localeCompare(a.listing_date ?? ""));
  return (ipo.lead_managers ?? []).flatMap((name) => {
    const key = managerKey(name);
    const issues = listed.filter((i) => (i.lead_managers ?? []).some((m) => managerKey(m) === key));
    return key && issues.length > 0 ? [{ name, issues }] : [];
  });
}
