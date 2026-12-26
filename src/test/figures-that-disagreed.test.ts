import { describe, expect, it } from "vitest";
import { fiscalYearCagr, PROFIT_ROW, REVENUE_ROW } from "../../supabase/functions/_shared/fiscal-growth";
import { subscriptionTotal } from "../../supabase/functions/_shared/ipo-subscription-total";
import { buildStockRow } from "../../supabase/functions/_shared/screener-row";
import { dropPromoSentences } from "../../supabase/functions/_shared/unlisted-text-clean";
import { keyMetricCards } from "@/lib/statements";
import { dedupeCalendarEvents } from "@/lib/calendar-events";
import { tidySectionCell } from "@/lib/ipo";

/** Figures that contradicted another figure on the same page until 26 Dec 2026. */
describe("fiscalYearCagr", () => {
  const grid = {
    periods: ["Mar 2023", "Mar 2024", "Mar 2025", "Mar 2026", "TTM"],
    rows: [{ label: "Sales", values: [1000, 1100, 1200, 1331, 5000] }, { label: "Net Profit", values: [-5, 10, 20, 30, 40] }],
  };
  it("compares fiscal years three apart and ignores the trailing twelve months", () => {
    expect(fiscalYearCagr(grid, REVENUE_ROW)).toBeCloseTo(10, 5);
  });
  it("has no rate from a loss, a missing year or a missing table", () => {
    expect(fiscalYearCagr(grid, PROFIT_ROW)).toBeNull();
    expect(fiscalYearCagr({ periods: ["Mar 2024", "Mar 2026"], rows: [{ label: "Sales", values: [1, 2] }] }, REVENUE_ROW)).toBeNull();
    expect(fiscalYearCagr(undefined, REVENUE_ROW)).toBeNull();
  });
  it("never measures from a year that ended in another month", () => {
    expect(fiscalYearCagr({ periods: ["Dec 2023", "Mar 2026"], rows: [{ label: "Sales", values: [1, 2] }] }, REVENUE_ROW)).toBeNull();
  });
});

describe("subscriptionTotal", () => {
  const sections = [{ title: "IPO Subscription Status", tables: [[
    ["Category", "Subscription (x)", "Shares Offered", "Shares bid for"],
    ["QIB (Ex Anchor)", "143.64", "3,13,01,913", "4,49,61,50,578"], ["NII", "146.42", "1,56,52,686", "2,29,18,95,356"],
    ["bNII (> ₹10L)", "160.69", "1,04,35,124", "1,67,68,23,188"], ["sNII (< ₹10L)", "117.88", "52,17,562", "61,50,72,168"],
    ["Retail", "82.54", "1,04,35,124", "86,13,35,454"], ["Employee", "22.68", "3,38,983", "76,86,874"], ["Total", "132.64", "5,77,28,706", "7,65,70,68,262"],
  ]] }];
  it("is the table's own total, not bids over an issue that counts anchor shares", () => {
    expect(subscriptionTotal(sections)).toBe(132.64);
  });
  it("weighs newer category figures by the shares on offer", () => {
    const live = [{ category: "Qualified Institutional", times: 143.61 }, { category: "Non Institutional", times: 146.41 }, { category: "Retail Individual", times: 82.54 }, { category: "Employee Reservations", times: 22.68 }, { category: "Total Subscription", times: 73.13 }];
    expect(subscriptionTotal(sections, live)).toBeCloseTo(132.62, 1);
  });
  it("falls back to the table when a group has no newer figure, and to nothing without a table", () => {
    expect(subscriptionTotal(sections, [{ category: "Retail Individual", times: 90 }])).toBe(132.64);
    expect(subscriptionTotal([{ title: "IPO Subscription Status", tables: [] }])).toBeNull();
    expect(subscriptionTotal(null)).toBeNull();
  });
});

describe("one P/E for a stock", () => {
  const stock = { symbol: "BOSCHLTD", name: "Bosch", sector: "Auto" };
  it("prefers the P/E on consolidated earnings over Yahoo's, which misses splits", () => {
    expect(buildStockRow(stock, { regularMarketPrice: 2900, trailingPE: 3.1 }, 64.3).pe).toBe(64.3);
    expect(buildStockRow(stock, { regularMarketPrice: 2900, trailingPE: 3.1 }).pe).toBe(3.1);
  });
  it("repeats the page's P/E in the key metrics", () => {
    const km = { valuation: { pPerEBasicExcludingExtraordinaryItemsTTM: 15.53 } };
    expect(keyMetricCards(km, [], [], undefined, 16.6)[0]).toMatchObject({ label: "P/E (TTM)", value: "16.6" });
    expect(keyMetricCards(km, [], [])[0].value).toBe("15.5");
    // A loss-making company's negative ratio is not a P/E.
    expect(keyMetricCards(km, [], [], undefined, -4)[0].value).toBe("15.5");
  });
});

describe("a claim our own shareholder list contradicts", () => {
  it("is dropped from NCDEX's description, and the rest stays", () => {
    expect(dropPromoSentences("NCDEX is an Indian commodity exchange. It is owned by the Ministry of Finance, Government of India."))
      .toBe("NCDEX is an Indian commodity exchange.");
  });
});

describe("small faults seen on the pages", () => {
  it("lists a board meeting once when NSE and BSE both announce it, keeping the row with the agenda", () => {
    const row = (source: string, detail: string | null) => ({ symbol: "HDFCBANK", company: "HDFC Bank Limited", event_date: "2027-01-16", purpose: "Financial Results", detail, source });
    expect(dedupeCalendarEvents([row("bse", null), row("nse", "To consider the results")]).map((e) => e.source)).toEqual(["nse"]);
  });
  it("shows a dash where the source's page printed the word null", () => {
    expect(tidySectionCell("null")).toBe("—");
    expect(tidySectionCell("Nullified")).toBe("Nullified");
  });
});
