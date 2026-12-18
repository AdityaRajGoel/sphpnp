import { describe, it, expect } from "vitest";
import { columnsWithData, moverDescription, moverList, moverMetaDescription } from "@/lib/market-movers";

const row = (over: Record<string, number | null> = {}) => ({ symbol: "RELIANCE", change_pct: 1.2, volume: null, value_cr: null, volume_vs_week: null, ...over });

describe("mover columns", () => {
  it("drops columns that no row has data for", () => {
    expect(columnsWithData(["volume", "value"], [row(), row()])).toEqual([]);
  });
  it("keeps a column when at least one row has a figure", () => {
    expect(columnsWithData(["volume", "value"], [row(), row({ volume: 500 })])).toEqual(["volume"]);
  });
  it("drops a column that fewer than half the rows fill", () => {
    const rows = [row({ volume: 5 }), ...Array.from({ length: 19 }, () => row())];
    expect(columnsWithData(["volume"], rows)).toEqual([]);
  });
  it("rewrites the intro when no row has volume or value", () => {
    const list = moverList("top-gainers")!;
    expect(moverDescription(list, [row()])).not.toMatch(/volume|traded value/i);
    expect(moverDescription(list, [row({ volume: 5 })])).toBe(list.description);
    expect(moverDescription(list, [])).toBe(list.description);
  });
  it("does not promise volume in the meta text when the columns are empty", () => {
    const list = moverList("top-gainers")!;
    const movers = [row(), row(), row()];
    const text = moverMetaDescription(list, movers, "2026-12-18T10:30:00Z")!;
    expect(text).not.toMatch(/volume/i);
  });
});
