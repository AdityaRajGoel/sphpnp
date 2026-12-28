import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseAmount } from "@/components/world/CurrencyConverter";
import { changeText, changeTone, convert, getLiveRates, getMarketBoard, getMarketCloses, latestFigure, LOCAL, money, rowFigure, rowRange, rowReturns, wholeUnits, yieldScale, type MarketRow } from "@/lib/market-pages";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
beforeEach(() => invoke.mockReset());

const rate = (per_usd: number) => ({ per_usd, previous: null, at: null });
const rates = { USD: rate(1), INR: rate(90), GBP: rate(0.75), JPY: rate(150) };
const row = (over: Partial<MarketRow>): MarketRow => ({
  symbol: "X", name: "X", kind: "price", unit: null, last: 100, currency: "USD", as_of: "2026-12-24", day: 1, week: 1, month: 1, quarter: 1, year: 1,
  high52: 120, low52: 80, spark: [], history: true, inr: { day: 2, week: 2, month: 2, quarter: 2, year: 2 }, ...over,
});

describe("asking for prices", () => {
  it("returns a full answer and names what it asked for", async () => {
    invoke.mockResolvedValue({ data: { success: true, slug: "uk", rows: [] }, error: null });
    await expect(getMarketBoard("uk")).resolves.toMatchObject({ slug: "uk" });
    expect(invoke).toHaveBeenCalledWith("fetch-market", { body: { market: "uk" } });
  });
  it.each([
    ["a board without rows", () => getMarketBoard("uk")],
    ["rates without figures", () => getLiveRates()],
    ["a chart without closes", () => getMarketCloses("^FTSE", "1y")],
  ])("fails on %s instead of handing it to the page", async (_, call) => {
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    await expect(call()).rejects.toThrow(/unavailable/);
  });
  it("passes on an error from the function", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("busy") });
    await expect(getLiveRates()).rejects.toThrow("busy");
  });
});

describe("converting money", () => {
  it("goes through the dollar both ways", () => {
    expect(convert(1, "USD", "INR", rates)).toBe(90);
    expect(convert(1, "GBP", "INR", rates)).toBeCloseTo(120, 10);
    expect(convert(120, "INR", "GBP", rates)).toBeCloseTo(1, 10);
    expect(convert(5, "EUR", "EUR", undefined)).toBe(5);
  });
  it("is null without both rates, never a guess", () => {
    expect(convert(1, "USD", "EUR", rates)).toBeNull();
    expect(convert(1, "USD", "INR", undefined)).toBeNull();
  });
  it("reads pence and cents as whole pounds and dollars", () => {
    expect(wholeUnits(13916, "GBp")).toEqual({ value: 139.16, currency: "GBP" });
    expect(wholeUnits(545.25, "USX")).toEqual({ value: 5.4525, currency: "USD" });
    expect(wholeUnits(10, "AED")).toEqual({ value: 10, currency: "AED" });
  });
  it("writes rupees in lakhs and keeps small amounts legible", () => {
    expect(money(929300, "INR")).toBe("₹9,29,300");
    expect(money(12345.6, "INR")).toBe("₹12,345.60");
    expect(money(0.0108, "USD")).toBe("$0.0108");
    expect(money(38.62, "AED")).toBe("AED 38.62");
  });
});

describe("a typed amount", () => {
  it.each([["2,500", 2500], ["1,00,000", 100000], ["99.5", 99.5], [".5", 0.5], ["7.", 7]])("reads %s", (text, value) => expect(parseAmount(text)).toBe(value));
  it.each(["", "abc", "1e9", "-5", "1.2.3", "99999999999999"])("refuses %j", (text) => expect(parseAmount(text)).toBeNull());
});

describe("a table row", () => {
  it("converts a price and keeps the local one beside it", () => {
    expect(rowFigure(row({ last: 7500, currency: "GBp" }), "INR", rates)).toEqual({ main: "₹9,000.00", local: "£75.00" });
    expect(rowFigure(row({}), LOCAL, rates)).toEqual({ main: "$100.00", local: null });
    expect(rowFigure(row({}), "USD", rates)).toEqual({ main: "$100.00", local: null });
  });
  it("shows the local price while rates are missing", () => {
    expect(rowFigure(row({}), "INR", undefined)).toEqual({ main: "$100.00", local: null });
  });
  it("never puts a currency on points, a yield or a rate", () => {
    expect(rowFigure(row({ kind: "index", last: 7430.93 }), "INR", rates).main).toBe("7,430.93");
    expect(rowFigure(row({ kind: "yield", last: 5.028 }), "INR", rates).main).toBe("5.03%");
    expect(rowFigure(row({ kind: "rate", last: 0.57331 }), LOCAL, rates).main).toBe("0.5733");
  });
  it("uses rupee returns for rupees only", () => {
    expect(rowReturns(row({}), "INR").day).toBe(2);
    expect(rowReturns(row({}), "JPY").day).toBe(1);
    expect(rowReturns(row({ inr: null }), "INR").day).toBe(1);
  });
  it("places the price in its range, or shows none", () => {
    expect(rowRange(row({}))).toEqual({ low: "$80.00", high: "$120.00", position: 50 });
    expect(rowRange(row({ high52: null }))).toBeNull();
    expect(rowRange(row({ high52: 80 }))).toBeNull();
  });
});

describe("changes", () => {
  it("does not sign a move that rounds to zero, and keeps yields in points", () => {
    expect(changeText(-0.001, "price")).toBe("0.00%");
    expect(changeText(1.234, "price")).toBe("+1.23%");
    expect(changeText(-0.05, "yield")).toBe("−0.05 pts");
    expect(changeText(null, "price")).toBe("—");
  });
  it("colours prices, never a rate or a yield", () => {
    expect(changeTone(1, "price")).toBe("text-gain");
    expect(changeTone(-1, "index")).toBe("text-destructive");
    expect(changeTone(1, "yield")).toBe("text-muted-foreground");
    expect(changeTone(1, "rate")).toBe("text-muted-foreground");
  });
});

it("picks the newest year a country has", () => {
  const f = (country_code: string, year: number, value: number) => ({ country_code, indicator_code: "G", year, value });
  expect(latestFigure([f("GBR", 2023, 1), f("GBR", 2025, 3), f("IND", 2026, 9)], "GBR", "G")?.value).toBe(3);
  expect(latestFigure([], "GBR", "G")).toBeNull();
});

it("marks a yield chart in even half points", () => {
  expect(yieldScale([3.47, null, 5.45])).toEqual([3, 3.5, 4, 4.5, 5, 5.5]);
  expect(yieldScale([4, 4])).toEqual([4, 4.5]);
  expect(yieldScale([null])).toEqual([0, 0.5]);
});
