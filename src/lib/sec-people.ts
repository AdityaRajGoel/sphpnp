/** The people behind a US company, from its filings: what insiders bought and sold, what the chief executive was paid, who holds more than 5%. */
import { supabase } from "@/integrations/supabase/client";
import { SETS_KEPT, type InsiderTrade } from "../../supabase/functions/_shared/sec-insiders";
import type { ChiefPay, PayYear } from "../../supabase/functions/_shared/sec-pay";
import type { Stake } from "../../supabase/functions/_shared/sec-stakes";

export type { ChiefPay, PayYear, Stake };
export type Trade = Pick<InsiderTrade, "accession" | "traded" | "kind" | "name" | "role" | "shares" | "price" | "value" | "held" | "planned"> & { /** How many more people report the same deal on forms of their own. */ also: number };
/** `until`: the last day whose forms have been read. */
export type Insiders = { until: string; trades: Trade[] };

const table = (name: string) => supabase.from(name as never);
/** As many as one answer can hold; the busiest companies file some hundreds a year. */
const MOST_TRADES = 1000;
const number = (value: unknown): number | null => (value === null ? null : Number(value));

export function yearBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  return date.toISOString().slice(0, 10);
}

/** One line for each deal: a fund, its manager and a family member may each file a form on the same shares. */
export function oneLineEach(trades: readonly Trade[]): Trade[] {
  const deals = new Map<string, Trade>();
  for (const t of trades) {
    const key = [t.traded, t.kind, t.shares, t.price, t.held].join(" "), first = deals.get(key);
    deals.set(key, first ? { ...first, also: first.also + 1 } : t);
  }
  return [...deals.values()];
}

/** A year of dealing up to the last day read, newest first; null until a whole year of archives has been read. */
export async function getInsiders(cik: number): Promise<Insiders | null> {
  const mark = await table("market_reports").select("as_of,sets:data->sets").eq("key", "insider-forms-read").maybeSingle();
  if (mark.error) throw new Error(mark.error.message);
  const read = mark.data as { as_of: string; sets: string[] | null } | null;
  if (!read || (read.sets?.length ?? 0) < SETS_KEPT) return null;
  const until = read.as_of;
  const { data, error } = await table("sec_insider_trades").select("accession,traded,kind,name,role,shares,price,value,held,planned").eq("cik", cik)
    .gt("traded", yearBefore(until)).order("traded", { ascending: false }).order("accession", { ascending: false }).limit(MOST_TRADES);
  if (error) throw new Error(error.message);
  return { until, trades: oneLineEach(((data ?? []) as Trade[]).map((t) => ({ ...t, shares: Number(t.shares), price: number(t.price), value: number(t.value), held: number(t.held), also: 0 }))) };
}

export type DealingTotal = { kind: Trade["kind"]; people: number; shares: number; value: number; /** Deals whose form gives no usable price, so the value leaves them out. */ unpriced: number; /** Percent of the shares sold or bought under a plan set in advance. */ planned: number | null };
/** What was bought and what was sold over the year; a side with no deals is left out. */
export function dealingTotals(trades: readonly Trade[]): DealingTotal[] {
  return (["bought", "sold"] as const).flatMap((kind) => {
    const own = trades.filter((t) => t.kind === kind), said = own.filter((t) => t.planned !== null);
    const sum = (list: readonly Trade[], of: (t: Trade) => number): number => list.reduce((total, t) => total + of(t), 0);
    if (own.length === 0) return [];
    return [{ kind, people: new Set(own.map((t) => t.name)).size, shares: sum(own, (t) => t.shares), value: sum(own, (t) => t.value ?? 0), unpriced: own.filter((t) => t.value === null).length, planned: said.length > 0 ? (sum(said.filter((t) => t.planned), (t) => t.shares) / sum(said, (t) => t.shares)) * 100 : null }];
  });
}
