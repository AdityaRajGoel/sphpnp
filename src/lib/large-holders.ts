import { supabase } from "@/integrations/supabase/client";
import type { LargeHolderChange } from "../../supabase/functions/_shared/large-holders";

/** Reads and wording for large_holder_changes (migration 20261230200000). */

export type Change = LargeHolderChange;
export type SideFilter = "all" | "bought" | "sold";
export type WhoFilter = "all" | "promoters" | "others";
export type Filters = { side: SideFilter; who: WhoFilter; company: string };

export const PAGE_SIZE = 50;
const WEEK_ROWS = 5;
const COLUMNS = "application_no,symbol,company,holder,holder_kind,promoter,side,mode,shares,pct,shares_after,pct_after,from_date,to_date,filed_at,regulation,document_url";

const table = () => supabase.from("large_holder_changes" as never) as ReturnType<typeof supabase.from>;
async function rows(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Change[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Change[];
}
const newest = () => table().select(COLUMNS).order("filed_at", { ascending: false }).order("application_no", { ascending: false });

/** What is safe to put inside a PostgREST `or` filter. */
export const searchTerm = (raw: string): string => raw.replace(/[^\p{L}\p{N} &.'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export async function loadChanges({ side, who, company }: Filters, page: number): Promise<Change[]> {
  let query = newest();
  if (side !== "all") query = query.eq("side", side);
  if (who !== "all") query = query.eq("promoter", who === "promoters");
  const term = searchTerm(company);
  if (term) query = query.or(`company.ilike."*${term}*",symbol.ilike."*${term}*"`);
  return await rows(query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1));
}

/** The day in India a filing reached the exchange. */
export const filedDate = (filedAt: string): string => new Date(Date.parse(filedAt) + 19_800_000).toISOString().slice(0, 10);

export const weekStart = (to: string): string => new Date(Date.parse(`${to}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);

/** The same holder, company and figures filed twice is one change. Unnamed holders cannot be told apart, so they stay. */
export function largest(list: readonly Change[], count = WEEK_ROWS): Change[] {
  const sorted = list.filter((c) => c.pct !== null && c.pct > 0).sort((a, b) => b.pct! - a.pct!);
  const key = (c: Change) => (c.holder ? [c.symbol, c.holder.toLowerCase(), c.side, c.pct, c.pct_after, c.to_date].join("|") : c.application_no);
  return [...new Map(sorted.map((c) => [key(c), c])).values()].slice(0, count);
}

/** The largest changes filed in the seven days up to the newest filing. */
export async function loadWeek(): Promise<{ from: string; to: string; rows: Change[] } | null> {
  const [last] = await rows(newest().limit(1));
  if (!last) return null;
  const to = filedDate(last.filed_at);
  const from = weekStart(to);
  const found = await rows(table().select(COLUMNS).gte("filed_at", `${from}T00:00:00+05:30`).not("pct", "is", null).order("pct", { ascending: false }).limit(40));
  return { from, to, rows: largest(found) };
}

export const SIDE_TEXT: Record<Change["side"], string> = { bought: "Bought", sold: "Sold", both: "Bought and sold", other: "Other change" };

/** The holder's name, or what kind of private holder it is. */
export function holderLabel(c: Pick<Change, "holder" | "holder_kind" | "promoter">): string {
  if (c.holder) return c.holder;
  const family = c.holder_kind === "family_trust";
  if (c.promoter === null) return family ? "A holder (family trust)" : "A holder (person)";
  if (c.promoter) return family ? "A promoter (family trust)" : "A promoter (person)";
  return family ? "An investor (family trust)" : "An investor (person)";
}

/** The stake before the change, only when the filed figures allow it. */
export function stakeBefore(c: Pick<Change, "side" | "pct" | "pct_after">): number | null {
  // A filed change of 0.00 is too small to read a "before" from.
  if (!c.pct || c.pct_after === null || (c.side !== "bought" && c.side !== "sold")) return null;
  const before = Math.round((c.side === "bought" ? c.pct_after - c.pct : c.pct_after + c.pct) * 100) / 100;
  return before >= 0 && before <= 100 ? before : null;
}

/** 9.38 -> "9.38%", 10 -> "10%". */
export const stake = (v: number): string => `${Number(v.toFixed(2))}%`;
