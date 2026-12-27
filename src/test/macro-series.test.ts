import { describe, expect, it, vi } from "vitest";

/** The table as PostgREST serves it: a thousand rows at most, and foreign rates since 2016 before India's own. */
const held = vi.hoisted(() => {
  const month = (i: number) => `${2016 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`;
  const foreign = Array.from({ length: 49 * 100 }, (_, i) => ({ series: `OECD10Y:C${i % 49}`, period: month(Math.floor(i / 49)), value: 3, change_pct: null, source: "oecd" }));
  return [...foreign, { series: "CPI (Combined)", period: "2026-11-01", value: 104, change_pct: 2.1, source: "mospi" }];
});
vi.mock("@/integrations/supabase/client", () => {
  const query = (rows: Record<string, unknown>[]) => ({
    select: () => query(rows),
    eq: (column: string, value: unknown) => query(rows.filter((r) => r[column] === value)),
    order: (column: string) => query([...rows].sort((a, b) => String(a[column]).localeCompare(String(b[column])))),
    then: (done: (answer: object) => void) => done({ data: rows.slice(0, 1000), error: null }),
  });
  return { supabase: { from: () => query(held) } };
});
import { macroSeries } from "@/lib/market-data";

describe("India's monthly figures", () => {
  it("arrive although foreign interest rates fill the same table", async () => {
    expect((await macroSeries()).map((p) => p.series)).toEqual(["CPI (Combined)"]);
  });
});
