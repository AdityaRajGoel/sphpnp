import { describe, expect, it } from "vitest";
import type { CalendarItem } from "@/lib/results-calendar";
import type { SurveillanceRow } from "@/lib/surveillance";
import type { Deal, FoSnapshot, Mover } from "@/lib/market-data";
import {
  asmHighStages, deliverySpikes, insiderBuys, latestDeals, nearLows, newHighs, oiChanges, pledgeUp, promoterDown, promoterUp, quarterChanges, resultsRows, volumeSpikes,
  type LiteRow, type PledgeRow,
} from "@/lib/screens";

const lite = (o: Partial<LiteRow> & { symbol: string }): LiteRow => ({ trade_date: "2026-12-11", close: 100, change_pct: 0, volume: 100000, deliv_per: 50, high_52: 120, low_52: 80, market_cap_cr: 1000, ...o });
const pl = (symbol: string, shp_date: string, promoter_pct: number | null, pledged: number | null = 0): PledgeRow => ({ company: `${symbol} Ltd`, symbol, shp_date, promoter_pct, pledged_pct_of_promoter: pledged });

describe("ownership screens", () => {
  const rows = [pl("A", "2026-06-30", 50), pl("A", "2026-09-30", 50.5, 2), pl("B", "2026-06-30", 60), pl("B", "2026-09-30", 59.5), pl("C", "2026-09-30", 40), pl("D", "2026-06-30", 10), pl("D", "2026-09-30", 10.1), pl("E", "2026-06-30", null), pl("E", "2026-09-30", 30)];
  const c = quarterChanges(rows, "promoter_pct");
  it("compares the latest filing with the one before it and skips single or null filings", () => {
    expect(c.map((x) => x.symbol).sort()).toEqual(["A", "B", "D"]);
  });
  it("promoter up needs a 0.25 point rise", () => {
    expect(promoterUp(c).map((r) => r.symbol)).toEqual(["A"]);
    expect(promoterDown(c).map((r) => r.symbol)).toEqual(["B"]);
  });
  it("pledge increase needs 1 point", () => {
    expect(pledgeUp(quarterChanges(rows, "pledged_pct_of_promoter")).map((r) => r.symbol)).toEqual(["A"]);
  });
});

describe("price and volume screens", () => {
  it("new highs: close at or above the high", () => {
    expect(newHighs([lite({ symbol: "X", close: 120, high_52: 120 }), lite({ symbol: "Y", close: 119, high_52: 120 }), lite({ symbol: "Z", close: null })]).map((r) => r.symbol)).toEqual(["X"]);
  });
  it("near low: within 5% above the low, larger companies first", () => {
    const r = nearLows([lite({ symbol: "S", close: 84, low_52: 80, market_cap_cr: 5 }), lite({ symbol: "B", close: 80, low_52: 80, market_cap_cr: 50 }), lite({ symbol: "F", close: 90, low_52: 80 }), lite({ symbol: "Z", low_52: 0 })]);
    expect(r.map((x) => x.symbol)).toEqual(["B", "S"]);
    expect(r[1].metric).toBe(5);
  });
  it("delivery: 10 points over average with enough volume", () => {
    const r = deliverySpikes([lite({ symbol: "A", deliv_per: 70 }), lite({ symbol: "B", deliv_per: 59 }), lite({ symbol: "C", deliv_per: 90, volume: 10 }), lite({ symbol: "D", deliv_per: 80 })], [{ symbol: "A", delivery_recent: 50 }, { symbol: "B", delivery_recent: 50 }, { symbol: "C", delivery_recent: 40 }, { symbol: "D", delivery_recent: null }]);
    expect(r.map((x) => [x.symbol, x.metric])).toEqual([["A", 20]]);
  });
  it("volume: 5x or more only", () => {
    const m = (symbol: string, v: number | null): Mover => ({ symbol, name: null, price: 1, change_pct: 1, value_cr: null, volume: null, volume_vs_week: v });
    expect(volumeSpikes([m("A", 4.9), m("B", 5), m("C", 90), m("D", null)]).map((r) => r.symbol)).toEqual(["C", "B"]);
  });
});

describe("disclosure screens", () => {
  const deal = (o: Partial<Deal>): Deal => ({ deal_key: "k", trade_date: "2026-12-10", kind: "bulk", symbol: "A", company: null, client: "Fund", side: "buy", quantity: 1e5, price: 100, ...o });
  it("latest deals: newest day, bulk and block only, by value", () => {
    const out = latestDeals([deal({ symbol: "A" }), deal({ symbol: "B", trade_date: "2026-12-11", quantity: 1e6 }), deal({ symbol: "C", trade_date: "2026-12-11", quantity: 2e6, kind: "block" }), deal({ symbol: "S", trade_date: "2026-12-11", kind: "short" })]);
    expect(out.date).toBe("2026-12-11");
    expect(out.rows.map((r) => r.symbol)).toEqual(["C", "B"]);
    expect(out.rows[0].metric).toBe(20);
  });
  it("insider buys sort by net purchase", () => {
    const n = (symbol: string, net: number) => ({ symbol, bought: net, sold: 0, net, promoterNet: 0, trades: 1 });
    expect(insiderBuys([n("A", 1e7), n("B", 5e7)]).map((r) => r.symbol)).toEqual(["B", "A"]);
  });
  it("results: one row per company, results meetings only, earliest first", () => {
    const e = (symbol: string, date: string, types: CalendarItem["types"]): CalendarItem => ({ event_key: symbol + date, symbol, company: `${symbol} Ltd`, event_date: date, purpose: "x", detail: null, source: "nse", types });
    expect(resultsRows([e("B", "2026-12-12", ["results"]), e("A", "2026-12-11", ["results"]), e("A", "2026-12-13", ["results"]), e("C", "2026-12-11", ["dividend"])]).map((r) => r.symbol)).toEqual(["A", "B"]);
  });
});

describe("derivatives screens", () => {
  const snap = (symbol: string, oi: number | null, change: number | null) => ({ symbol, fut_oi: oi, fut_oi_change: change, trade_date: "2026-12-11" }) as FoSnapshot;
  it("OI change: 10% either way against yesterday's open interest", () => {
    const r = oiChanges([snap("A", 1100, 100), snap("B", 1000, 50), snap("C", 900, -100), snap("D", null, null), snap("E", 100, 100)]);
    expect(r.map((x) => [x.symbol, x.metric])).toEqual([["A", 10], ["C", -10]]);
  });
  it("ASM: stage III or higher, not GSM", () => {
    const row = (symbol: string, measure: SurveillanceRow["measure"], stage: string): SurveillanceRow => ({ symbol, measure, stage, detail: "", asOf: null });
    expect(asmHighStages([row("A", "asm_long", "III"), row("B", "asm_long", "IV"), row("C", "asm_long", "II"), row("D", "gsm", "VI")]).map((r) => r.symbol)).toEqual(["B", "A"]);
  });
});
