/**
 * What each part of a company's business sold and earned: the segment tables of a results
 * filing. The column rule is the one in xbrl.ts: a context id starting "One" is the quarter,
 * "Four" the year to date, and the declared period is never trusted.
 */
import { readFacts, toNumber, type Fact } from "./xbrl-facts.ts";

export type Segment = { name: string; revenue: number | null; result: number | null; assets: number | null; liabilities: number | null };
export type SegmentPeriod = {
  segments: Segment[];
  /** Revenue of all segments, sales between them, and what is left: rupees. */
  gross: number | null;
  inter: number | null;
  net: number | null;
};
export type SegmentReport = { quarter: SegmentPeriod; ytd: SegmentPeriod | null };

const NAME = "DescriptionOfReportableSegment";
const MEASURES = {
  SegmentRevenue: "revenue",
  SegmentProfitLossBeforeTaxAndFinanceCosts: "result",
  SegmentAssets: "assets",
  SegmentLiabilities: "liabilities",
} as const;
type Measure = keyof typeof MEASURES;
const WANTED = new Set<string>([NAME, ...Object.keys(MEASURES), "InterSegmentRevenue", "SegmentRevenueFromOperations"]);
/** Segments that miss the filed total by more than this are a filer's unit slip, not a breakdown. */
const TOTAL_TOLERANCE = 0.02;

const blank = (name: string): Segment => ({ name, revenue: null, result: null, assets: null, liabilities: null });

function period(facts: Fact[], names: Map<string, string>, column: "One" | "Four"): SegmentPeriod | null {
  const total = (name: string) => toNumber(facts.find((f) => f.name === name && f.context === `${column}D`)?.value);
  const segments = new Map<string, Segment>();
  for (const f of facts) {
    if (!(f.name in MEASURES) || !f.context.startsWith(`${column}Reportable`)) continue;
    // Assets and liabilities are balances ("...I"); their segment's name is filed under "...D".
    const name = names.get(f.context) ?? names.get(f.context.replace(/I$/, "D"));
    const value = toNumber(f.value);
    if (!name || value === null) continue;
    const field = MEASURES[f.name as Measure];
    const segment = segments.get(name) ?? blank(name);
    segments.set(name, { ...segment, [field]: segment[field] ?? value });
  }
  // A business sold or demerged stays in the table as a row of zeros (Vedanta, September 2026).
  const list = [...segments.values()].filter((s) => s.revenue || s.result || s.assets);
  // A table of zeros is how a filer says "not disclosed".
  const allZero = (field: "assets" | "liabilities") => list.every((s) => !s[field]);
  const noAssets = allZero("assets");
  const noLiabilities = allZero("liabilities");
  const cleaned = list.map((s) => ({ ...s, assets: noAssets ? null : s.assets, liabilities: noLiabilities ? null : s.liabilities }));
  if (cleaned.filter((s) => s.revenue).length < 2) return null;

  const gross = total("SegmentRevenue");
  const sum = cleaned.reduce((n, s) => n + (s.revenue ?? 0), 0);
  if (gross && Math.abs(sum - gross) > Math.abs(gross) * TOTAL_TOLERANCE) return null;
  return { segments: cleaned, gross, inter: total("InterSegmentRevenue"), net: total("SegmentRevenueFromOperations") };
}

/** Null when the company reports one segment, or the figures do not add up to their own total. */
export function parseSegments(xml: string): SegmentReport | null {
  const facts = readFacts(xml, (name) => WANTED.has(name));
  const names = new Map(facts.filter((f) => f.name === NAME && f.value).map((f) => [f.context, f.value]));
  const quarter = period(facts, names, "One");
  return quarter ? { quarter, ytd: period(facts, names, "Four") } : null;
}
