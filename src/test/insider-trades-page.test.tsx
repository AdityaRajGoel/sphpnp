import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import TradesTable from "@/components/insider-trades/TradesTable";
import {
  closeFilters, COLUMNS, dedupe, kindLabel, money, priceCheck, summarize, tradeDay, windowStart, type Closes, type Trade, type TradeRow,
} from "@/lib/insider-trades-page";

const trade = (over: Partial<Trade> = {}): Trade => ({
  disclosure_id: "1", symbol: "ABC", category: "Promoters", transaction: "buy", mode: "Market Purchase", security: "Equity",
  quantity: 100, value: 10000, holding_after_pct: 1, traded_from: "2026-12-28", traded_to: "2026-12-28",
  disclosed_at: "2026-12-29T10:00:00+00:00", xbrl_url: "https://x/a.xml", ...over,
});
const closes: Closes = new Map([["ABC|2026-12-28", 100], ["DEF|2026-12-28", 100]]);

describe("insider trades page", () => {
  it("never asks for a person's name", () => expect(COLUMNS).not.toContain("person"));
  it("says the kind of insider in plain words", () => {
    expect(kindLabel("Promoters")).toBe("Promoter");
    expect(kindLabel("Employees/Designated Employees")).toBe("Employee");
    expect(kindLabel("Directors Immediate Relative")).toBe("Relative of a director");
    expect(kindLabel(null)).toBe("Not stated");
  });
  it("dates by the trade, else by the day in India it was disclosed", () => {
    expect(tradeDay(trade())).toBe("2026-12-28");
    expect(tradeDay(trade({ traded_to: null, disclosed_at: "2026-12-28T20:00:00+00:00" }))).toBe("2026-12-29");
  });
  it("counts seven calendar days including today", () => expect(windowStart("2026-12-30", 7)).toBe("2026-12-24"));
  it("counts a trade filed again once, but keeps equal lines of one filing", () => {
    const a = trade({ disclosure_id: "a", xbrl_url: "f1" }), b = trade({ disclosure_id: "b", xbrl_url: "f1" });
    const again = trade({ disclosure_id: "c", xbrl_url: "f2" }), other = trade({ disclosure_id: "d", xbrl_url: "f2", quantity: 5 });
    expect(dedupe([a, b, again, other]).map((t) => t.disclosure_id)).toEqual(["a", "b", "d"]);
  });
  it("checks the filed price against the day's close", () => {
    expect(priceCheck(trade({ value: 13900 }), closes)).toBe("ok");
    expect(priceCheck(trade({ value: 14100 }), closes)).toBe("far");
    expect(priceCheck(trade({ value: 100 }), closes)).toBe("far");
    expect(priceCheck(trade({ symbol: "ZZZ" }), closes)).toBe("unchecked");
    expect(priceCheck(trade({ value: 0 }), closes)).toBe("unchecked");
  });
  it("nets each company and leaves out odd, non-equity and off-market rows", () => {
    const rows = [
      trade({ disclosure_id: "1" }),
      trade({ disclosure_id: "2", transaction: "sell", mode: "Market Sale", quantity: 40, value: 4000 }),
      trade({ disclosure_id: "3", symbol: "DEF", transaction: "sell", mode: "Market Sale", quantity: 30, value: 3000 }),
      trade({ disclosure_id: "4", value: 500 }),
      trade({ disclosure_id: "5", security: "Warrant" }),
      trade({ disclosure_id: "6", mode: "Gift" }),
      trade({ disclosure_id: "7", traded_to: "2026-11-01" }),
    ];
    const s = summarize(rows, closes, "2026-12-24", "2026-12-30");
    expect(s.buying.map((r) => [r.symbol, r.net])).toEqual([["ABC", 6000]]);
    expect(s.selling.map((r) => [r.symbol, r.net])).toEqual([["DEF", -3000]]);
    expect([s.companiesBought, s.companiesSold, s.netBought, s.netSold, s.leftOut]).toEqual([1, 1, 6000, 3000, 1]);
  });
  it("asks for closes a day at a time, in requests short enough for the proxy", () => {
    expect(closeFilters(["ABC|d1", "DEF|d1", "ABC|d2"], (d) => `trade_date.eq.${d}`)).toEqual(['and(trade_date.eq.d1,symbol.in.("ABC","DEF")),and(trade_date.eq.d2,symbol.in.("ABC"))']);
    const many = closeFilters(Array.from({ length: 500 }, (_, i) => `SYMBOL${i}|d1`), (d) => `trade_date.eq.${d}`);
    expect(many.length).toBeGreaterThan(1);
    expect(Math.max(...many.map((f) => f.length))).toBeLessThan(1500);
    expect(closeFilters([], String)).toEqual([]);
  });
  it("is empty without trades", () => {
    const s = summarize([], closes, "2026-12-24", "2026-12-30");
    expect([s.companiesBought, s.companiesSold, s.buying.length]).toEqual([0, 0, 0]);
  });
  it("writes rupees in lakh and crore", () => {
    expect(money(45097470076)).toBe("₹4,509.75 crore");
    expect(money(242792)).toBe("₹2.43 lakh");
    expect(money(5000)).toBe("₹5,000");
  });
  it("shows a row without a name, and says when a value does not fit", () => {
    const row: TradeRow = { ...trade({ value: 2244, quantity: 1400000, transaction: "sell", mode: "Market Sale" }), company: "Abc Limited", check: "far" };
    render(<MemoryRouter><TradesTable rows={[row]} /></MemoryRouter>);
    expect(screen.getByText("Promoter")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abc Limited" })).toHaveAttribute("href", "/stock/ABC");
    expect(screen.getByText("Does not fit the share price, so not in the totals")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Filing/ })).toHaveAttribute("href", "https://x/a.xml");
  });
});
