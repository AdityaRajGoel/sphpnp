import { signedNumber } from "@/lib/format-market";
import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** What the screen rules in screens.ts, holding-streaks.ts and screens-joined.ts share. */

export const MAX_ROWS = 200;
export const STALE_MS = 10 * 60_000;

export const fixed = (v: number, d = 2) => v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (v: number, unit: string) => signedNumber(v, 2, unit);
export const monthYear = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
export const newest = (days: readonly string[]): string | null => days.reduce<string | null>((max, d) => (max === null || d > max ? d : max), null);

export type Query = ReturnType<typeof supabase.from>;
export type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
export const table = (name: string) => supabase.from(name as never) as Query;

/** Every row of a view, past the 1,000 one answer carries. `order` must make each row's place certain. */
export function readAll<T>(name: string, columns: string, order: string[], narrow: (q: ReturnType<Query["select"]>) => ReturnType<Query["select"]> = (q) => q): Promise<T[]> {
  return allPages<T>((from, to) => order.reduce((q, column) => q.order(column as never), narrow(table(name).select(columns))).range(from, to) as unknown as Page<T>);
}
