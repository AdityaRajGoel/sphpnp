import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bondKind, couponFromSymbol, goldBondMonth, issuerName, parseCompanyTrades, parseDebtList, parseGoldBonds, parseGovernmentTrades, withGovernmentList } from "../../supabase/functions/_shared/nse-bonds";

const file = (name: string) => readFileSync(`src/test/fixtures/nse-bonds/${name}`, "utf8");
const gsec = JSON.parse(file("gsec.json"));
const list = parseDebtList(file("DEBT.csv"));
const bySymbol = (rows: typeof list, symbol: string) => rows.find((b) => b.symbol === symbol);

describe("NSE's list of bonds", () => {
  it("reads the issuer, coupon, dates and the ISIN the header does not name", () => {
    expect(bySymbol(list, "667GS2035")).toEqual({
      isin: "IN0020210152", symbol: "667GS2035", series: "GS", kind: "government", issuer: "Government of India", coupon: 6.67,
      face_value: 100, paid_up: 100, listed_on: "2021-09-14", matures_on: "2035-12-15", outstanding: null,
    });
    expect(bySymbol(list, "82HUDCO27")).toMatchObject({ kind: "company", coupon: 8.2, face_value: 1000, matures_on: "2027-03-05" });
  });
  it("leaves out social-stock-exchange donations, which repay nothing", () => {
    expect(bySymbol(list, "UNZCZP-SE")).toBeUndefined();
  });
  it("is empty when the file changes shape, so a sync can refuse it", () => {
    expect(parseDebtList("NAME,ISIN\nA,B")).toEqual([]);
    expect(parseDebtList("")).toEqual([]);
  });
  it("sorts bonds into the four kinds and writes issuers properly", () => {
    expect([bondKind("TB", "Government of India"), bondKind("SG", "Punjab State"), bondKind("GS", "GOVERNMENT OF INDIA"), bondKind("GS", "Telangana State"), bondKind("N4", "REC Limited")])
      .toEqual(["treasury_bill", "state", "government", "state", "company"]);
    expect([issuerName("Tamilnadu State", "state"), issuerName("PUDUCHERRY - UNION TERRITORY", "state"), issuerName("Jammu & Kashmir State", "state"), issuerName("GOVERNMENT OF INDIA", "government"), issuerName("REC  Limited", "company")])
      .toEqual(["Tamil Nadu", "Puducherry", "Jammu and Kashmir", "Government of India", "REC Limited"]);
  });
  it("adds the amount outstanding, and the older bonds the file leaves out", () => {
    const all = withGovernmentList(list, gsec);
    expect(bySymbol(all, "667GS2035")).toMatchObject({ outstanding: 1229350000000, matures_on: "2035-12-15" });
    expect(bySymbol(all, "706GS2046")).toMatchObject({ kind: "government", issuer: "Government of India", coupon: 7.06, matures_on: null });
    expect(all).toHaveLength(list.length + 1);
  });
  it("reads a coupon from a bond's name", () => {
    expect(["706GS2046", "92GS2030", "1018GS2026", "697GR2034", "GS220230C", "364D070127"].map(couponFromSymbol)).toEqual([7.06, 9.2, 10.18, 6.97, null, null]);
  });
});

describe("the day's bond trades", () => {
  it("keeps only bonds that traded, with the date of the trade", () => {
    const trades = parseGovernmentTrades(gsec);
    expect(trades.find((t) => t.code === "IN0020210152")).toEqual({ code: "IN0020210152", trade_date: "2026-12-28", price: 94.35, prev_close: 94.22, change_pct: expect.closeTo(0.138, 2), volume: 100, value: expect.any(Number) });
    expect(trades.some((t) => t.code === "IN0020210202")).toBe(false);
  });
  it("reads company bonds, whose previous close is called close", () => {
    const trades = parseCompanyTrades(JSON.parse(file("bonds.json")));
    expect(trades.find((t) => t.code === "INE031A07840")).toEqual({ code: "INE031A07840", trade_date: "2026-12-28", price: 1065, prev_close: 1069, change_pct: -0.37, volume: 10350, value: 11024095.5 });
    expect(trades.some((t) => t.code === "INE002A08708")).toBe(false);
  });
  it("gives nothing without a date or for a broken answer", () => {
    expect(parseGovernmentTrades({ data: gsec.data })).toEqual([]);
    expect(parseCompanyTrades(null)).toEqual([]);
  });
});

describe("gold bonds", () => {
  it("takes the maturity month from the name, in all the ways NSE shortens it", () => {
    expect(["SGBAUG28V", "SGBJU29III", "SGBJ28VIII", "SGBDC27VII", "SGBDEC26", "SGBN28VIII", "SGBMR29XII", "SGBXX28"].map(goldBondMonth))
      .toEqual(["2028-08-01", "2029-06-01", "2028-01-01", "2027-12-01", "2026-12-01", "2028-11-01", "2029-03-01", null]);
  });
  it("reads the issue price, the trade and the year's range", () => {
    const { bonds, trades } = parseGoldBonds(JSON.parse(file("sgb.json")));
    expect(bonds.find((b) => b.symbol === "SGBAUG28V")).toEqual({ symbol: "SGBAUG28V", matures_month: "2028-08-01", issue_price: 5284, week52_high: 18800, week52_low: 12152, change_30d_pct: -2.26, change_1y_pct: -16.42 });
    expect(trades.find((t) => t.code === "SGBAUG28V")).toMatchObject({ trade_date: "2026-12-28", price: 12380, prev_close: 12485.41, volume: 1318 });
  });
});
