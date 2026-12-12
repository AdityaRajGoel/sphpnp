import { supabase } from "@/integrations/supabase/client";

const DAYS = 45;
const ROWS_PER_INDEX = 40;

/** The last ~30 sessions of closes for several indices in one query, oldest first, keyed by upper-case index name. */
export async function recentIndexCloses(names: readonly string[]): Promise<Record<string, number[]>> {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("index_valuation_daily" as never)
    .select("index_name,trade_date,close")
    .or(names.map((n) => `index_name.ilike.${n}`).join(","))
    .gte("trade_date", since)
    .order("trade_date")
    .limit(names.length * ROWS_PER_INDEX);
  if (error) throw new Error(error.message);
  const out: Record<string, number[]> = {};
  for (const r of (data ?? []) as { index_name: string; close: number | null }[]) {
    if (r.close === null) continue;
    (out[r.index_name.toUpperCase()] ??= []).push(r.close);
  }
  return out;
}
