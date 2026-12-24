import { describe, expect, it } from "vitest";
import {
  boardMix, boardOrder, crore, groupPenalties, segmentHeadline, segmentView, signed, type Filed,
} from "@/lib/filing-facts";
import type { Director } from "../../supabase/functions/_shared/filing-governance";
import type { SegmentReport } from "../../supabase/functions/_shared/filing-segments";

const seg = (name: string, revenue: number, result: number | null = null) => ({ name, revenue, result, assets: null, liabilities: null });
const filing = (period_end: string, segments: ReturnType<typeof seg>[], basis: Filed<SegmentReport>["basis"] = "consolidated"): Filed<SegmentReport> => ({
  period_end, basis, source_url: null, filed_at: null,
  data: { quarter: { segments, gross: null, inter: null, net: null }, ytd: { segments: [], gross: null, inter: null, net: null } } as unknown as SegmentReport,
});
const director = (over: Partial<Director>): Director => ({ name: "A", din: null, category: "Independent", roles: [], appointed: null, reappointed: null, listed_boards: null, ...over });

describe("segmentView", () => {
  const view = segmentView([
    filing("2026-09-30", [seg("Retail", 100, 10), seg("Oil to Chemicals (O2C)", 300, 60)]),
    filing("2026-06-30", [seg("Retail", 90, 9)]),
    filing("2025-09-30", [seg("Retail", 80, 8), seg("Oil to chemicals (O2C)", 200, 50)]),
  ])!;

  it("orders by revenue with each segment's share and margin", () => {
    expect(view.lines.map((l) => [l.name, l.share, l.margin])).toEqual([["Oil to Chemicals (O2C)", 75, 20], ["Retail", 25, 10]]);
  });
  it("gives no margin when the loss or profit is larger than the segment's sales", () => {
    const [bank, treasury] = segmentView([filing("2026-09-30", [seg("Bank", 1000, 200), seg("Unallocated", 6, -509)])])!.lines;
    expect([bank.margin, treasury.margin, treasury.result]).toEqual([20, null, -509]);
  });
  it("compares with the same quarter a year earlier, however the name was capitalised", () => {
    expect(view.lines.map((l) => l.yoy)).toEqual([50, 25]);
  });
  it("keeps a gap where a quarter did not report the segment", () => {
    expect(view.periods).toEqual(["2025-09-30", "2026-06-30", "2026-09-30"]);
    expect(view.lines[0].history).toEqual([200, null, 300]);
  });
  it("never compares consolidated segments with standalone ones", () => {
    const mixed = segmentView([filing("2026-09-30", [seg("Retail", 100)]), filing("2025-09-30", [seg("Retail", 50)], "standalone")])!;
    expect(mixed.lines[0].yoy).toBeNull();
    expect(mixed.periods).toEqual(["2026-09-30"]);
  });
  it("shows nothing without filings or revenue", () => {
    expect(segmentView([])).toBeNull();
    expect(segmentView([filing("2026-09-30", [seg("Retail", 0)])])).toBeNull();
  });
});

describe("segmentHeadline", () => {
  const headline = (...segments: ReturnType<typeof seg>[]) => segmentHeadline(segmentView([filing("2026-09-30", segments)])!);
  it("names one segment when it leads both", () => {
    expect(headline(seg("Oil", 300, 60), seg("Retail", 100, 20))).toBe("Oil brought in 75% of segment revenue and 75% of segment profit.");
  });
  it("names both when a smaller segment earns more", () => {
    expect(headline(seg("Retail", 300, 10), seg("Digital", 100, 30))).toBe("Retail brought in 75% of segment revenue; Digital made 75% of segment profit.");
  });
  it("says a segment made a loss instead of giving shares of profit", () => {
    expect(headline(seg("Core", 460, 59), seg("Emerging", 210, -45))).toBe("Core brought in 69% of segment revenue; Emerging made a loss.");
    expect(headline(seg("Core", 460, 59), seg("Emerging", 210, -45), seg("Other", 10, -1))).toContain("; 2 segments made a loss.");
  });
  it("leaves profit out when a segment's is missing", () => {
    expect(headline(seg("Oil", 300, 60), seg("Retail", 100))).toBe("Oil brought in 75% of segment revenue.");
  });
});

describe("board helpers", () => {
  it("puts the chair first, then executives, without touching the input", () => {
    const board = [director({ name: "I" }), director({ name: "E", category: "Executive" }), director({ name: "C", roles: ["Chairperson"] })];
    expect(boardOrder(board).map((d) => d.name)).toEqual(["C", "E", "I"]);
    expect(board[0].name).toBe("I");
    expect(boardMix(board)).toBe("2 independent, 1 executive");
  });
  it("joins identical orders into one line with a count", () => {
    const p = { authority: "State Tax", date: "2026-08-12", action: "Penalty", reason: "Lapse", impact: null };
    expect(groupPenalties([p, { ...p }, { ...p, date: "2026-09-01" }]).map((g) => g.orders)).toEqual([2, 1]);
  });
});

describe("figures", () => {
  it("writes crore with Indian grouping", () => {
    expect(crore(2_316_010_000_000)).toBe("₹2,31,601 Cr");
    expect(crore(382_000_000)).toBe("₹38.2 Cr");
    expect(crore(-5_000_000)).toBe("-₹0.50 Cr");
  });
  it("signs a change", () => {
    expect([signed(4.25), signed(-0.6), signed(0)]).toEqual(["+4.3%", "-0.6%", "0.0%"]);
  });
});
