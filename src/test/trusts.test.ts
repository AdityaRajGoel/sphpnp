import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import raw from "./fixtures/trusts/nse.json";
import { rowsOfDay, parsePayout, parseTrustActions, parseTrustHistory, trustPrice, TRUST_SERIES } from "../../supabase/functions/_shared/nse-trusts";
import { parseNseBhavdataFull } from "../../supabase/functions/_shared/market-files";
import { trustFact } from "../../supabase/functions/_shared/assistant-lookup";
import { arrangeTrusts, paidByYear, paidShare, payoutParts, priceChange, trustDescription, trustFrom, trustTitle, withPayouts, type Trust } from "@/lib/trusts";
import { renderTrustPage, trustsFrom } from "../../scripts/lib/trust-routes.mjs";

const trust = (over: Partial<Trust> = {}): Trust => ({
  symbol: "EMBASSY", kind: "reit", name: "Embassy Office Parks REIT", isin: "INE041025011", face_value: 300, as_of: "2026-12-28", price: 426.04, volume: 735192, turnover_lacs: 3128.21, deliv_pct: 85.46, change_pct: -0.15,
  high_52: 450, low_52: 380, first_day: "2025-12-29", price_1y: 400, paid_1y: 26.35, payouts_1y: 4, interest_1y: 0.6, dividend_1y: 3.2, capital_1y: 22.5, other_1y: 0.05, last_ex_date: "2026-10-30", last_amount: 7.07, ...over,
});

describe("parsePayout: what a unit was paid and what it was made of", () => {
  it("reads the amount before the label", () => {
    expect(parsePayout("Distribution - Rs 7.07 Per Unit Consisting Of Re 0.14 Per Unit As Interest/ Re 0.86 Per Unit As Dividend/ Rs 6.07 Per Unit As Repayment Of Spv Level Debt"))
      .toEqual({ amount: 7.07, interest: 0.14, dividend: 0.86, capital: 6.07, other: 0 });
  });
  it("reads the label before the amount, and an 'and' that belongs to a label", () => {
    expect(parsePayout("Distribution - Rs 5.25 Per Unit Consisting Of Interest - Rs 1.89 Per Unit/ Repayment Of Spv Debt And Ncds - Rs 2.71 Per Unit/ Dividend - Re 0.63 Per Unit/ Interest On Fixed Deposit - Re 0.02 Per Unit"))
      .toEqual({ amount: 5.25, interest: 1.89, dividend: 0.63, capital: 2.71, other: 0.02 });
  });
  it("splits parts joined by 'and', by an ampersand, or by nothing", () => {
    expect(parsePayout("Distribution - Rs 1.556 Consists Of Rs 1.388 In The Form Of Dividend And Re 0.030 In The Form Of Interest And Re 0.138 In The Form Repayment Of Capital"))
      .toEqual({ amount: 1.556, interest: 0.03, dividend: 1.388, capital: 0.138, other: 0 });
    expect(parsePayout("Distribution - Rs 2.40 Per Unit Consists Of Interest Rs 2.38 Per Unit & Other Income Re 0.02 Per Unit")).toMatchObject({ interest: 2.38, other: 0.02 });
    expect(parsePayout("Distribution - Rs 2.45 Per Unit Consisting Of Interest - Rs 1.74 Per Unit Principal Payment - Re 0.67 Per Unit Other Income - Re 0.04 Per Unit"))
      .toEqual({ amount: 2.45, interest: 1.74, dividend: 0, capital: 0.67, other: 0.04 });
  });
  it("adds the parts up when the filing gives no total", () => {
    expect(parsePayout("Interest Amount- Rs 1.90 Per Unit/Dividend - Rs 1.10 Per Unit")).toMatchObject({ amount: 3, interest: 1.9, dividend: 1.1 });
  });
  it("takes a payout of one kind whole", () => {
    expect(parsePayout("Distribution - Rs 1.99 Per Unit In The Form Of Interest")).toMatchObject({ amount: 1.99, interest: 1.99 });
  });
  it("keeps the total but no parts when they do not add up or are not given", () => {
    expect(parsePayout("Distribution - Rs 2.43 Per Unit Consists Of Interest - Rs 2.42/Other Income - Re 0.10")).toEqual({ amount: 2.43, interest: null, dividend: null, capital: null, other: null });
    expect(parsePayout("Distribution - 4.8376 Per Unit")).toEqual({ amount: 4.8376, interest: null, dividend: null, capital: null, other: null });
  });
  it("ignores a rights issue and an entry without an amount", () => {
    expect(parsePayout("Rights 10:63")).toBeNull();
    expect(parsePayout("Distribution")).toBeNull();
  });
});

describe("reading NSE", () => {
  it("takes the trust's name and its payouts from the corporate actions", () => {
    const { profile, payouts } = parseTrustActions(raw.embassy);
    expect(profile).toEqual({ symbol: "EMBASSY", kind: "reit", name: "Embassy Office Parks REIT", isin: "INE041025011", face_value: 300 });
    expect(payouts[0]).toMatchObject({ ex_date: "2026-10-30", record_date: "2026-10-31", amount: 7.07 });
    expect(parseTrustActions(raw.vertis).payouts).toHaveLength(1);
    expect(parseTrustActions({ data: [], msg: "no data found" })).toEqual({ profile: null, payouts: [] });
  });
  it("reads the price history in the columns of the daily file", () => {
    expect(parseTrustHistory({ data: raw.history })[0]).toEqual({ symbol: "EMBASSY", trade_date: "2026-12-28", prev_close: 426.69, high: 428.99, low: 423.11, close: 426.04, volume: 735192, turnover_lacs: 3128.2139, trades: 24399, deliv_pct: 85.46 });
  });
  it("picks only the trusts out of the daily price file", () => {
    const csv = ["SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE, HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE, TTL_TRD_QNTY, TURNOVER_LACS, NO_OF_TRADES, DELIV_QTY, DELIV_PER",
      "EMBASSY, RR, 28-Dec-2026, 426.69, 426.02, 428.99, 423.11, 426.01, 426.04, 425.50, 735192, 3128.21, 24399, 628279, 85.46", "TCS, EQ, 28-Dec-2026, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1"].join("\n");
    expect(parseNseBhavdataFull(csv, TRUST_SERIES).map(trustPrice)).toEqual([expect.objectContaining({ symbol: "EMBASSY", close: 426.04, deliv_pct: 85.46 })]);
  });
});

describe("the sums on a trust's page", () => {
  it("gives the year's payouts as a share of the price, and nothing when it paid nothing", () => {
    expect(paidShare(trust())!).toBeCloseTo(6.18, 2);
    expect(paidShare(trust({ paid_1y: 0 }))).toBeNull();
  });
  it("adds payouts to the price change only where a price a year ago is known", () => {
    expect(priceChange(trust())!).toBeCloseTo(6.51, 2);
    expect(withPayouts(trust())!).toBeCloseTo(13.1, 1);
    expect(withPayouts(trust({ price_1y: null }))).toBeNull();
  });
  it("lists what the year was made of, largest first, and stays silent when a filing did not say", () => {
    expect(payoutParts(trust()).map((p) => p.label)).toEqual(["Capital returned", "Dividend", "Interest", "Other income"]);
    expect(payoutParts(trust({ interest_1y: null }))).toEqual([]);
  });
  it("counts two entries on one ex-date as one payout", () => {
    expect(paidByYear([{ ex_date: "2026-06-03", amount: 1 }, { ex_date: "2026-06-03", amount: 0.5 }, { ex_date: "2025-01-02", amount: 2 }]))
      .toEqual([{ year: 2026, amount: 1.5, times: 1 }, { year: 2025, amount: 2, times: 1 }]);
  });
  it("sorts by share of price with trusts that paid nothing last", () => {
    const rows = [trust({ symbol: "A", paid_1y: 0 }), trust({ symbol: "B", paid_1y: 40 }), trust({ symbol: "C", kind: "invit" })];
    expect(arrangeTrusts(rows, "all", "paid").map((t) => t.symbol)).toEqual(["B", "C", "A"]);
    expect(arrangeTrusts(rows, "invit", "name").map((t) => t.symbol)).toEqual(["C"]);
  });
  it("reads numbers that arrive as text", () => {
    expect(trustFrom({ symbol: "X", price: "91.37", price_1y: null, as_of: "2026-12-28" })).toMatchObject({ price: 91.37, price_1y: null, as_of: "2026-12-28" });
  });
});

describe("what the trust pages say elsewhere", () => {
  it("keeps titles and descriptions inside what a search result shows", () => {
    for (const t of [trust(), trust({ name: "POWERGRID Infrastructure Investment Trust", symbol: "PGINVIT", kind: "invit" })]) {
      expect(trustTitle(t).length).toBeLessThanOrEqual(60);
      expect(trustDescription(t).length).toBeLessThanOrEqual(160);
    }
  });
  it("gives Ask AI the payout beside the price", () => {
    expect(trustFact({ ...trust() })).toContain("paid per unit in the past year");
  });
  it("writes a static page with a head and the figures", () => {
    const shell = "<html><head><title>x</title><meta name=\"description\" content=\"x\" /></head><body><noscript>x</noscript><div id=\"root\"></div></body></html>";
    const html = renderTrustPage(shell, trustsFrom([{ ...trust(), price: "426.04" }])[0]);
    expect(html).toContain("Embassy Office Parks REIT (EMBASSY): Price and Payouts");
    expect(html).toContain("₹26.35 a unit paid in the past year in 4 payouts");
  });
});

describe("rowsOfDay", () => {
  it("drops the day before's file that NSE serves again for a holiday", () => {
    const thursday = [{ symbol: "EMBASSY", trade_date: "2026-12-24" }, { symbol: "ANZEN", trade_date: "2026-12-24" }];
    expect(rowsOfDay(thursday, "2026-12-24")).toHaveLength(2);
    expect(rowsOfDay(thursday, "2026-12-25")).toEqual([]);
  });
});
