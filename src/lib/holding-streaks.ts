import { fixed, MAX_ROWS, monthYear, readAll, signed, table } from "@/lib/screens-shared";
import type { ScreenRow } from "@/lib/screens";

/**
 * Runs of quarter ends in which the promoter, FII or DII holding rose or fell. Counted by the
 * holding_streaks view; the rule is stated there and in STREAK_RULE_NOTE.
 */

export type HolderGroup = "Promoter" | "FII" | "DII";
export type Direction = "up" | "down";
export type HoldingStreak = {
  symbol: string; company_name: string | null; category: HolderGroup; direction: Direction; quarters: number;
  from_pct: number; from_date: string; to_pct: number; quarter_end: string; change: number;
};

export const STREAK_SCREEN_QUARTERS = 4;
export const STREAK_LINE_QUARTERS = 3;
export const STREAK_MIN_MOVE_PTS = 0.05;
export const STREAK_RULE_NOTE = `Only quarter ends are compared, each with the one just before it. A change under ${STREAK_MIN_MOVE_PTS} of a percentage point is neither a rise nor a fall and ends the run.`;

const COLUMNS = "symbol,company_name,category,direction,quarters,from_pct,from_date,to_pct,quarter_end,change";

export const fetchStreaks = (): Promise<HoldingStreak[]> =>
  readAll<HoldingStreak>("holding_streaks", COLUMNS, ["symbol", "category"], (q) => q.gte("quarters", STREAK_SCREEN_QUARTERS));

export async function fetchStockStreaks(symbol: string): Promise<HoldingStreak[]> {
  const { data, error } = await table("holding_streaks").select(COLUMNS).eq("symbol", symbol).gte("quarters", STREAK_LINE_QUARTERS);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as HoldingStreak[];
}

/** Runs of at least the screen's length, the largest change over the run first. */
export function streakRows(rows: readonly HoldingStreak[], who: HolderGroup, direction: Direction): ScreenRow[] {
  return rows
    .filter((r) => r.category === who && r.direction === direction && r.quarters >= STREAK_SCREEN_QUARTERS)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.symbol.localeCompare(b.symbol))
    .slice(0, MAX_ROWS)
    .map((r) => ({
      symbol: r.symbol, name: r.company_name, metric: r.change, display: signed(r.change, " pts"),
      detail: `${fixed(r.from_pct)}% to ${fixed(r.to_pct)}%, ${r.quarters} quarters in a row to ${monthYear(r.quarter_end)}`,
    }));
}

const WHO: Record<HolderGroup, string> = { Promoter: "Promoters", FII: "Foreign investors", DII: "Indian institutions" };
const ORDER: HolderGroup[] = ["Promoter", "FII", "DII"];

export function streakSentences(rows: readonly HoldingStreak[]): { key: HolderGroup; text: string }[] {
  return ORDER.flatMap((group) => {
    const r = rows.find((x) => x.category === group && x.quarters >= STREAK_LINE_QUARTERS);
    if (!r) return [];
    // One template each way, so the whole sentence stays one text node for the Hindi dictionary.
    const [from, to, month] = [fixed(r.from_pct), fixed(r.to_pct), monthYear(r.quarter_end)];
    const text = r.direction === "up"
      ? `${WHO[group]}: up ${r.quarters} quarters in a row, from ${from}% to ${to}%, to ${month}`
      : `${WHO[group]}: down ${r.quarters} quarters in a row, from ${from}% to ${to}%, to ${month}`;
    return [{ key: group, text }];
  });
}
