/** Every NSE index over 3 months to 10 years, to the last month end (view index_span_closes, migration 20270102110000). */
import { supabase } from "@/integrations/supabase/client";

export const SPANS = [
  { id: "3m", label: "3 months", years: 0.25 }, { id: "6m", label: "6 months", years: 0.5 }, { id: "1y", label: "1 year", years: 1 },
  { id: "3y", label: "3 years", years: 3 }, { id: "5y", label: "5 years", years: 5 }, { id: "10y", label: "10 years", years: 10 },
] as const;
export type SpanId = (typeof SPANS)[number]["id"];
export type SpanCloses = { index_name: string; month_end: string; close_0m: number } & { [K in `close_${SpanId}`]: number | null };
export type IndexSpans = { name: string; changes: Record<SpanId, number | null> };

/** Not shares: a fear gauge, a dividend counter, and indices that multiply or reverse a day's move. */
const NOT_SHARES = /VIX|Dividend Points|Inverse|Leverage/i;

/** Changes in per cent; past a year, the yearly rate that gives the same total. */
export function indexSpans(rows: readonly SpanCloses[]): IndexSpans[] {
  return rows.filter((r) => !NOT_SHARES.test(r.index_name)).map((r) => ({
    name: r.index_name.replace(/^NIFTY(?=[ \d])/, "Nifty"),
    changes: Object.fromEntries(SPANS.map((s) => {
      const base = Number(r[`close_${s.id}`] ?? 0);
      return [s.id, base > 0 ? ((Number(r.close_0m) / base) ** (1 / Math.max(1, s.years)) - 1) * 100 : null];
    })) as Record<SpanId, number | null>,
  }));
}

/** Largest first, an index too new for the span last, and narrowed to names that hold every word typed. */
export function rankSpans(rows: readonly IndexSpans[], by: SpanId, typed = ""): IndexSpans[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => words.every((w) => r.name.toLowerCase().includes(w)))
    .sort((a, b) => (b.changes[by] ?? -Infinity) - (a.changes[by] ?? -Infinity) || a.name.localeCompare(b.name));
}

export async function loadIndexSpans(): Promise<SpanCloses[]> {
  // About 170 rows, one an index.
  const { data, error } = await supabase.from("index_span_closes" as never).select("*").order("index_name").limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SpanCloses[];
}
