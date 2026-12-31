import { describe, expect, it } from "vitest";
import type { StoredEvent } from "@/lib/company-events";
import type { CalendarEvent, FpiSector } from "@/lib/market-data";
import type { MetricRow } from "@/lib/screener-metrics";
import { chunks, datesAhead, flowText, foreignFlows, otherSectors, recentAnnouncements, sectorFigures, sectorThemes } from "@/lib/sector-page";

const NOW = new Date("2026-12-29T12:00:00Z");
const stock = (symbol: string, o: Partial<{ change: number; cap: number; pe: number; year: number; growth: number; sector: string; updated: string }> = {}): MetricRow => ({
  symbol,
  quote: { symbol, name: `${symbol} Ltd`, sector: o.sector ?? "Auto", price: 100, change_pct: o.change ?? 0, volume: 1, pe: o.pe ?? 0, market_cap: o.cap ?? 0, high_52: 0, low_52: 0, updated_at: o.updated ?? "2026-12-29T10:00:00Z" } as MetricRow["quote"],
  fundamentals: o.growth === undefined ? null : ({ sales_growth_yoy: o.growth } as MetricRow["fundamentals"]),
  risk: o.year === undefined ? null : ({ return_1y: o.year } as MetricRow["risk"]),
  scores: null,
  factors: null,
});

describe("the sector added up", () => {
  const rows = [
    stock("A", { change: 2, cap: 300, pe: 10, year: 5, growth: 4 }),
    stock("B", { change: -1, cap: 100, pe: -3, year: 20 }),
    stock("C", { change: 0, pe: 30, year: -10 }),
  ];
  const f = sectorFigures(rows, NOW);

  it("weights the day's change by market value and counts rises and falls", () => {
    expect(f.changePct).toBeCloseTo((2 * 300 - 100) / 400);
    expect([f.rose, f.fell, f.unchanged]).toEqual([1, 1, 1]);
    expect(f.cap).toBe(400);
  });

  it("takes the middle company, counting only a positive P/E", () => {
    expect(f.pe).toEqual({ value: 20, count: 2 });
    expect(f.year).toEqual({ value: 5, count: 3 });
    expect(f.growth).toEqual({ value: 4, count: 1 });
  });

  it("is null, not zero, when nothing is known", () => {
    const empty = sectorFigures([stock("Z")], NOW);
    expect([empty.cap, empty.pe, empty.year, empty.growth, empty.changePct]).toEqual([null, null, null, null, null]);
  });

  it("lists only rises as rises and falls as falls, biggest first", () => {
    const many = sectorFigures([1, 2, 3, 4, 5, 6].flatMap((n) => [stock(`U${n}`, { change: n }), stock(`D${n}`, { change: -n })]), NOW);
    expect(many.rises.map((m) => m.changePct)).toEqual([6, 5, 4, 3, 2]);
    expect(many.falls.map((m) => m.changePct)).toEqual([-6, -5, -4, -3, -2]);
  });

  it("does not mix two sessions", () => {
    const mixed = sectorFigures([stock("NEW", { change: 1, cap: 10 }), stock("OLD", { change: 9, cap: 10, updated: "2026-12-28T10:00:00Z" })], NOW);
    expect(mixed.rises.map((m) => m.symbol)).toEqual(["NEW"]);
  });

  it("lists the other sectors with their day", () => {
    const others = otherSectors([stock("A", { cap: 5, change: 1 }), stock("M", { sector: "Metals", cap: 7, change: -2 }), stock("G", { sector: "General", cap: 9 })], "Auto", NOW);
    expect(others.map((s) => [s.name, s.changePct])).toEqual([["Metals", -2]]);
  });
});

const flow = (fortnight_end: string, sector: string, equity_net_cr: number | null, equity_auc_cr: number | null): FpiSector =>
  ({ fortnight_end, sector, equity_net_cr, equity_auc_cr }) as FpiSector;

describe("foreign investors", () => {
  const rows = [
    flow("2026-11-30", "Power", 999, 999),
    flow("2026-12-15", "Power", -100, 1000),
    flow("2026-12-15", "Oil, Gas & Consumable Fuels", 30, 2000),
    flow("2026-12-15", "Financial Services", 5000, 5000),
  ];

  it("adds up the NSDL sectors mapped to ours for the newest fortnight only", () => {
    expect(foreignFlows(rows, "Energy")).toEqual({
      fortnightEnd: "2026-12-15", net: -70, held: 3000,
      lines: [{ sector: "Oil, Gas & Consumable Fuels", net: 30, held: 2000 }, { sector: "Power", net: -100, held: 1000 }],
    });
  });

  it("has nothing for a sector with no honest match", () => {
    for (const sector of ["Banking", "NBFC", "Insurance", "Defence", "Tech", "Diversified"]) expect(foreignFlows(rows, sector)).toBeNull();
    expect(foreignFlows(rows, "Metals")).toBeNull();
  });

  it("gives no total held when a part is missing", () => {
    expect(foreignFlows([flow("2026-12-15", "Power", 1, null)], "Energy")?.held).toBeNull();
  });

  it("says bought or sold in words", () => {
    expect(flowText(-18414)).toMatch(/^Sold ₹/);
    expect(flowText(12)).toMatch(/^Bought ₹/);
    expect(flowText(0)).toBe("No net buying or selling");
  });
});

const event = (key: string, o: Partial<StoredEvent>): StoredEvent =>
  ({ event_key: key, symbol: "X", kind: "order", event_date: "2026-12-10", filed_at: "2026-12-10T10:00:00Z", party: "Railways", amount: 120_949_687, title: null, detail: null, is_update: false, extra: {}, ...o }) as StoredEvent;

describe("what was announced", () => {
  const today = "2026-12-30";

  it("keeps the past 30 days, newest first", () => {
    const found = recentAnnouncements([
      event("old", { kind: "capacity", filed_at: "2026-11-29T10:00:00Z" }),
      event("edge", { kind: "started", filed_at: "2026-11-30T10:00:00Z" }),
      event("new", { kind: "acquisition", filed_at: "2026-12-29T10:00:00Z" }),
      event("placed", { kind: "order_given" }),
    ], today);
    expect(found.map((e) => e.event_key)).toEqual(["new", "edge"]);
  });

  it("does not count an order told of again", () => {
    const found = recentAnnouncements([
      event("award", { event_date: "2026-10-01", filed_at: "2026-10-01T10:00:00Z" }),
      event("signed", {}),
    ], today);
    expect(found).toEqual([]);
  });
});

describe("dates ahead", () => {
  const day = (key: string, event_date: string, source: "nse" | "bse" = "nse"): CalendarEvent =>
    ({ event_key: key, company: "Acme Ltd", symbol: "ACME", event_date, purpose: "Financial Results", source }) as CalendarEvent;

  it("runs from today to 30 days on and drops the second exchange's copy", () => {
    const found = datesAhead([day("past", "2026-12-29"), day("last", "2027-01-29"), day("over", "2027-01-30"), day("today", "2026-12-30"), day("copy", "2026-12-30", "bse")], "2026-12-30");
    expect(found.map((e) => e.event_key)).toEqual(["today", "last"]);
  });

  it("shows a company once though the exchanges spell its name differently", () => {
    const other = { ...day("bse", "2026-12-30", "bse"), company: "The Acme Company" };
    expect(datesAhead([other, day("nse", "2026-12-30")], "2026-12-30")).toHaveLength(1);
  });
});

describe("themes and reads", () => {
  it("links a theme that holds at least two of the sector's stocks", () => {
    expect(sectorThemes(["HAL", "MAZDOCK"]).map((t) => t.slug)).toContain("defence");
    expect(sectorThemes(["HAL"])).toEqual([]);
  });

  it("splits a long list of symbols", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
