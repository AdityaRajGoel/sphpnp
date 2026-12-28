import { supabase } from "@/integrations/supabase/client";
import type { Director, Governance } from "../../supabase/functions/_shared/filing-governance";
import type { RelatedParties } from "../../supabase/functions/_shared/filing-related-parties";
import type { SegmentReport } from "../../supabase/functions/_shared/filing-segments";
import type { Sustainability } from "../../supabase/functions/_shared/filing-sustainability";
import type { ShareholderVote } from "../../supabase/functions/_shared/filing-votes";
import { signedPercent } from "@/lib/format-market";

/**
 * Facts from a company's own exchange filings (stock_filing_facts, written by
 * sync-stock-filings): segments, board, related-party deals, sustainability, votes.
 */
export type Filed<T> = { period_end: string; basis: "consolidated" | "standalone" | null; source_url: string | null; filed_at: string | null; data: T };
export type BoardSeat = { din: string; symbol: string };
export type FilingFacts = {
  /** Newest quarter first. */
  segments: Filed<SegmentReport>[];
  governance: Filed<Governance> | null;
  relatedParties: Filed<RelatedParties> | null;
  sustainability: Filed<Sustainability> | null;
  votes: Filed<ShareholderVote>[];
  /** Other listed companies on whose boards this company's directors sit. */
  seats: BoardSeat[];
};

type Row = Filed<unknown> & { kind: "segments" | "governance" | "related_parties" | "sustainability" | "votes" };

const MAX_ROWS = 60;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export async function loadFilingFacts(symbol: string): Promise<FilingFacts> {
  const { data, error } = await table("stock_filing_facts")
    .select("kind,period_end,basis,source_url,filed_at,data")
    .eq("symbol", symbol).order("period_end", { ascending: false }).limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Row[];
  const of = <T,>(kind: Row["kind"]) => rows.filter((r) => r.kind === kind) as Filed<T>[];
  const governance = of<Governance>("governance")[0] ?? null;
  return {
    segments: of<SegmentReport>("segments"),
    governance,
    relatedParties: of<RelatedParties>("related_parties")[0] ?? null,
    sustainability: of<Sustainability>("sustainability")[0] ?? null,
    votes: of<ShareholderVote>("votes"),
    seats: governance ? await loadSeats(symbol, governance.data.directors) : [],
  };
}

/** The other boards are an extra: without them the board list still shows. */
async function loadSeats(symbol: string, directors: Director[]): Promise<BoardSeat[]> {
  const dins = directors.flatMap((d) => (d.din ? [d.din] : []));
  if (dins.length === 0) return [];
  const { data, error } = await table("listed_board_seats").select("din,symbol").in("din", dins).neq("symbol", symbol).limit(200);
  return error ? [] : ((data ?? []) as unknown as BoardSeat[]);
}

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export type SegmentLine = {
  name: string;
  revenue: number;
  /** Share of all segments' revenue, percent. */
  share: number;
  /** Change on the same quarter a year earlier, percent. */
  yoy: number | null;
  result: number | null;
  /** Result as a percentage of the segment's revenue. */
  margin: number | null;
  /** Revenue by quarter, oldest first; null where the segment was not reported. */
  history: (number | null)[];
};
export type SegmentView = { lines: SegmentLine[]; periods: string[]; inter: number | null };

const yearBefore = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4, 7)}`;

/** The latest quarter by segment, against a year earlier and across the quarters held. Largest first. */
export function segmentView(filings: Filed<SegmentReport>[]): SegmentView | null {
  const latest = filings[0];
  if (!latest) return null;
  // Consolidated and standalone segments are different businesses; never compare across them.
  const comparable = filings.filter((f) => f.basis === latest.basis);
  const revenueIn = (filing: Filed<SegmentReport> | undefined, name: string) =>
    filing?.data.quarter.segments.find((s) => key(s.name) === key(name))?.revenue ?? null;
  const yearAgo = comparable.find((f) => f.period_end.slice(0, 7) === yearBefore(latest.period_end));
  const oldestFirst = [...comparable].reverse();
  const segments = latest.data.quarter.segments;
  const total = segments.reduce((sum, s) => sum + Math.max(s.revenue ?? 0, 0), 0);
  if (total <= 0) return null;
  const lines = segments.flatMap((s): SegmentLine[] => {
    if (!s.revenue || s.revenue <= 0) return [];
    const before = revenueIn(yearAgo, s.name);
    return [{
      name: s.name,
      revenue: s.revenue,
      share: (s.revenue / total) * 100,
      yoy: before && before > 0 ? (s.revenue / before - 1) * 100 : null,
      result: s.result,
      // A result larger than the sales (treasury, "unallocated", a new business) is not a margin.
      margin: s.result === null || Math.abs(s.result) > s.revenue ? null : (s.result / s.revenue) * 100,
      history: oldestFirst.map((f) => revenueIn(f, s.name)),
    }];
  }).sort((a, b) => b.revenue - a.revenue);
  return { lines, periods: oldestFirst.map((f) => f.period_end), inter: latest.data.quarter.inter };
}

/** Which business sells most and which earns most, in one sentence. */
export function segmentHeadline({ lines }: SegmentView): string | null {
  const profits = lines.filter((l) => (l.result ?? 0) > 0);
  const totalProfit = profits.reduce((sum, l) => sum + (l.result ?? 0), 0);
  const top = lines[0];
  if (!top) return null;
  const sales = `${top.name} brought in ${Math.round(top.share)}% of segment revenue`;
  const earner = [...profits].sort((a, b) => (b.result ?? 0) - (a.result ?? 0))[0];
  if (!earner || lines.some((l) => l.result === null)) return `${sales}.`;
  // A share of profit means nothing once a loss is netted against it.
  const losing = lines.filter((l) => (l.result ?? 0) < 0);
  if (losing.length === 1) return `${sales}; ${losing[0].name} made a loss.`;
  if (losing.length > 1) return `${sales}; ${losing.length} segments made a loss.`;
  const part = Math.round(((earner.result ?? 0) / totalProfit) * 100);
  return earner.name === top.name ? `${sales} and ${part}% of segment profit.` : `${sales}; ${earner.name} made ${part}% of segment profit.`;
}

/** The chair first, then executives, then the rest, each in filing order. */
export function boardOrder(directors: Director[]): Director[] {
  const rank = (d: Director) => (d.roles.includes("Chairperson") ? 0 : d.category === "Executive" ? 1 : 2);
  return [...directors].sort((a, b) => rank(a) - rank(b));
}

/** "4 independent, 3 executive, 1 non-executive" */
export function boardMix(directors: Director[]): string {
  const count = (c: Director["category"]) => directors.filter((d) => d.category === c).length;
  return ([["independent", count("Independent")], ["executive", count("Executive")], ["non-executive", count("Non-executive")]] as const)
    .filter(([, n]) => n > 0).map(([label, n]) => `${n} ${label}`).join(", ");
}

export type FiledPenalty = Governance["penalties"][number] & { orders: number };

/** Orders filed with the same authority, day and wording become one line with a count. */
export function groupPenalties(penalties: Governance["penalties"]): FiledPenalty[] {
  const groups = new Map<string, FiledPenalty>();
  for (const p of penalties) {
    const id = `${p.authority}|${p.date}|${p.action}|${p.reason}`;
    groups.set(id, { ...p, orders: (groups.get(id)?.orders ?? 0) + 1 });
  }
  return [...groups.values()];
}

/** Rupees in crore, as the site writes them: ₹2,31,601 Cr, ₹38.2 Cr. */
export function crore(rupees: number): string {
  const cr = rupees / 1e7;
  const digits = Math.abs(cr) >= 100 ? 0 : Math.abs(cr) >= 1 ? 1 : 2;
  return `${cr < 0 ? "−" : ""}₹${Math.abs(cr).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })} Cr`;
}

export const signed = (value: number, digits = 1): string => signedPercent(value, digits);

const UTC = { timeZone: "UTC" } as const;
/** A filed calendar date: 2026-09-30 is that day everywhere. */
export const filedDay = (iso: string): string => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", ...UTC });
export const filedMonth = (iso: string): string => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", ...UTC });
