import { describe, expect, it } from "vitest";
import type { CalendarItem } from "@/lib/results-calendar";
import type { SurveillanceRow } from "@/lib/surveillance";
import type { Deal, FoSnapshot } from "@/lib/market-data";
import {
  asmHighStages, deliverySpikes, holdingDown, holdingUp, insiderBuys, latestDeals, nearLows, newHighs, oiChanges, pledgeUp, promoterDown, promoterUp, quarterChanges, resultsRows, volumeSpikes,
  type HoldingChange, type LiteRow, type PledgeRow,
} from "@/lib/screens";
import { SCREENS } from "@/lib/screens";
import { streakRows, streakSentences, type HoldingStreak } from "@/lib/holding-streaks";
import { dividendRunRows, highsOnMoreTrading, ordersAboveSales, promoterBuys, resultRunRows } from "@/lib/screens-joined";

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

describe("FII and DII holding screens", () => {
  const h = (symbol: string, category: "FII" | "DII", before_pct: number, pct: number): HoldingChange => ({ symbol, company_name: `${symbol} Ltd`, category, quarter_end: "2026-09-30", pct, before_pct, change: Math.round((pct - before_pct) * 100) / 100 });
  const rows = [h("A", "FII", 5, 6), h("B", "FII", 5, 12.5), h("C", "FII", 5, 5.99), h("D", "FII", 9, 4), h("A", "DII", 8, 3), h("E", "DII", 1, 2.2)];
  it("needs one point either way, largest move first, and keeps the two kinds apart", () => {
    expect(holdingUp(rows, "FII").map((r) => [r.symbol, r.metric])).toEqual([["B", 7.5], ["A", 1]]);
    expect(holdingDown(rows, "FII").map((r) => [r.symbol, r.metric])).toEqual([["D", -5]]);
    expect(holdingUp(rows, "DII").map((r) => r.symbol)).toEqual(["E"]);
    expect(holdingDown(rows, "DII").map((r) => r.symbol)).toEqual(["A"]);
  });
  it("shows both quarters' figures", () => {
    expect(holdingUp(rows, "FII")[0]).toMatchObject({ name: "B Ltd", detail: expect.stringMatching(/^5\.00% to 12\.50%, quarter to Sept? 2026$/) });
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
  it("volume screen shows the value traded against the stock's own average, highest first", () => {
    const t = (symbol: string, times: number, value_cr = 10) => ({ symbol, name: `${symbol} Ltd`, trade_date: "2026-12-29", value_cr, average_cr: value_cr / times, times });
    const rows = volumeSpikes([t("A", 4.9), t("B", 5), t("PREMEXPLN", 272.9, 1112.7), t("TINY", 40, 0.99)]);
    expect(rows.map((r) => r.symbol)).toEqual(["PREMEXPLN", "B"]);
    expect(rows[0]).toMatchObject({ display: "272.9x", metric: 272.9, detail: "₹1,112.70 Cr traded, against ₹4.08 Cr on average" });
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

describe("holding streaks", () => {
  const s = (symbol: string, category: HoldingStreak["category"], direction: HoldingStreak["direction"], quarters: number, from_pct: number, to_pct: number): HoldingStreak =>
    ({ symbol, company_name: `${symbol} Ltd`, category, direction, quarters, from_pct, to_pct, from_date: "2025-09-30", quarter_end: "2026-09-30", change: Math.round((to_pct - from_pct) * 100) / 100 });
  const rows = [s("A", "FII", "up", 4, 12.1, 15.8), s("B", "FII", "up", 6, 1, 9), s("C", "FII", "up", 3, 1, 30), s("D", "FII", "down", 5, 9, 4), s("A", "DII", "up", 4, 1, 2)];
  it("a screen needs four quarters, one group and one direction, largest change first", () => {
    expect(streakRows(rows, "FII", "up").map((r) => r.symbol)).toEqual(["B", "A"]);
    expect(streakRows(rows, "FII", "down").map((r) => [r.symbol, r.metric])).toEqual([["D", -5]]);
  });
  it("says one plain line per group from three quarters, promoters first, and nothing otherwise", () => {
    const lines = streakSentences([s("A", "DII", "down", 3, 8, 7), s("A", "FII", "up", 4, 12.1, 15.8), s("A", "Promoter", "up", 2, 50, 51)]);
    expect(lines.map((l) => l.key)).toEqual(["FII", "DII"]);
    expect(lines[0].text).toMatch(/^Foreign investors: up 4 quarters in a row, from 12\.10% to 15\.80%, to Sept? 2026$/);
    expect(lines[1].text).toMatch(/^Indian institutions: down 3 quarters/);
    expect(streakSentences([])).toEqual([]);
  });
});

describe("joined screens", () => {
  it("orders: total must be above a known year's sales", () => {
    const t = (symbol: string, amount: number | null) => ({ symbol, company: symbol, valued: 2, amount, since: null });
    const sales = ["A", "B", "C"].map((symbol) => ({ symbol, year_end: "2026-03-31", sales: 1e9 }));
    const out = ordersAboveSales([t("A", 2.5e9), t("B", 1e9), t("C", null), t("NOSALES", 9e9)], sales);
    expect(out.map((r) => [r.symbol, r.metric])).toEqual([["A", 2.5]]);
    expect(out[0].detail).toMatch(/^2 orders worth ₹250\.00 Cr, against sales of ₹100\.00 Cr in the year to Mar 2026$/);
  });
  it("results: longer runs first, then larger sales", () => {
    const run = (symbol: string, quarters: number, sales: number) => ({ symbol, company_name: symbol, quarters, quarter_end: "2026-09-30", sales, sales_before: 1, profit: 2, profit_before: -1 });
    expect(resultRunRows([run("S", 4, 10), run("L", 4, 100), run("LONG", 9, 1), run("SHORT", 3, 9)]).map((r) => r.symbol)).toEqual(["LONG", "L", "S"]);
  });
  it("dividends: longest run, then larger company", () => {
    const run = (symbol: string, years: number) => ({ symbol, company_name: symbol, years, year_end: "2026-03-31", payout_pct: 29 });
    const out = dividendRunRows([run("A", 10), run("B", 10), run("C", 12), run("D", 9)], new Map([["B", 500], ["A", 5]]));
    expect(out.map((r) => r.symbol)).toEqual(["C", "B", "A"]);
  });
  it("52-week high: same day, more than the average and at least ₹1 crore", () => {
    const price = (symbol: string, close = 120) => lite({ symbol, close, high_52: 120 });
    const t = (symbol: string, value_cr: number, average_cr: number, trade_date = "2026-12-11") => ({ symbol, name: symbol, trade_date, value_cr, average_cr, times: Math.round((value_cr / average_cr) * 10) / 10 });
    const out = highsOnMoreTrading(["UP", "QUIET", "OLD", "SMALL", "LOW", "NONE"].map((s) => price(s, s === "LOW" ? 100 : 120)), [t("UP", 30, 10), t("QUIET", 9, 10), t("OLD", 30, 10, "2026-12-10"), t("SMALL", 0.5, 0.1), t("LOW", 30, 10)]);
    expect(out.map((r) => r.symbol)).toEqual(["UP"]);
  });
  it("promoter buys: promoters only, market only, net of sales", () => {
    const t = (symbol: string, category: string, transaction: string, value: number, mode = "Market Purchase") => ({ symbol, category, transaction, mode, value });
    const out = promoterBuys([t("A", "Promoter Group", "buy", 3e7), t("A", "Promoter", "sell", 1e7, "Market Sale"), t("B", "Director", "buy", 9e7), t("C", "Promoter", "buy", 9e7, "Off Market"), t("D", "Promoter", "sell", 9e7, "Market Sale")]);
    expect(out.map((r) => [r.symbol, r.display])).toEqual([["A", "₹2.00 Cr"]]);
  });
  it("every screen has its own id, a rule and a source", () => {
    expect(new Set(SCREENS.map((d) => d.id)).size).toBe(SCREENS.length);
    expect(SCREENS.every((d) => d.rule && d.source)).toBe(true);
  });
});
