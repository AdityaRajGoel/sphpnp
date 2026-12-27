import { describe, expect, it } from "vitest";
import {
  INDUSTRY, mergeIndicators, parseCardStatistics, parseFundAssets, parseGeneralPremium, parseLifePremium, type Indicator,
} from "../../supabase/functions/_shared/company-indicators";

const table = (rows: (string | number)[][]) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("\n")}</table>`;
const find = (rows: Indicator[], symbol: string, metric: string) => rows.find((r) => r.symbol === symbol && r.metric === metric)?.points[0];

describe("Life Insurance Council page", () => {
  const month = (m: string) => [`FOR THE MONTH ${m}-2026`, `UPTO THE MONTH ${m}-2026`, `FOR THE MONTH ${m}-2025`, `UPTO THE MONTH ${m}-2025`, "YTD Variation in %"];
  const insurer = (n: string, name: string, total: (string | number)[]) => [[n, name, ...Array(10).fill("")], ["", "Individual Single Premium", ...Array(10).fill("1.00")], ["", "Total", ...total]];
  const page = (head = ["S.no", "PARTICULARS", ...month("November"), ...month("November")]) => table([
    head,
    ...insurer("1", "ACKO LIFE INSURANCE COMPANY LIMITED", ["23.51", "137.15", "4.36", "48.63", "182%", "203", "1571", "200", "1502", "4%"]),
    ...insurer("5", "AXIS MAX LIFE INSURANCE LIMITED", ["1,342.11", "9000.00", "1122.69", "8000.00", "12%", "61,077", "500000", "79960", "480000", "4%"]),
    ["", "PRIVATE TOTAL", "17037.34", "1", "14532.50", "1", "1%", "9", "9", "9", "9", "1%"],
    ...insurer("27", "LIFE INSURANCE CORPORATION OF INDIA", ["16138.01", "1", "15869.71", "1", "1%", "1180932", "1", "1377455", "1", "1%"]),
    ["", "GRAND TOTAL", "33428.27", "1", "31119.64", "1", "1%", "1904613", "1", "2206878", "1", "1%"],
  ]);

  it("reads the month's premium and policies for each listed insurer, with a year earlier", () => {
    const rows = parseLifePremium(page());
    expect(find(rows, "MFSL", "life_premium")).toEqual(["2026-11-01", 1342.11, 1122.69]);
    expect(find(rows, "LICI", "life_policies")).toEqual(["2026-11-01", 1_180_932, 1_377_455]);
    expect(find(rows, INDUSTRY, "life_premium")).toEqual(["2026-11-01", 33_428.27, 31_119.64]);
    expect(new Set(rows.map((r) => r.symbol))).toEqual(new Set(["MFSL", "LICI", INDUSTRY]));
  });
  it("refuses a page whose columns have moved, or that is something else", () => {
    expect(parseLifePremium(page(["S.no", "PARTICULARS", "NOTE", ...month("November"), ...month("November")]))).toEqual([]);
    expect(parseLifePremium("<html>Service unavailable</html>")).toEqual([]);
  });
});

describe("General Insurance Council sheet", () => {
  const head = [null, "Fire", "Motor Total", "Health ", "Grand Total", "Growth %"];
  const grid = (title: string) => [
    [`GROSS DIRECT PREMIUM INCOME : FOR THE PERIOD UPTO ${title}  (Rs. in crs.)`], head, ["General Insurers"],
    ["ICICI Lombard General Insurance Co Ltd", 1, 8082.986, 6773.16, 20391.33, 0.07], ["Previous Year", 1, 7301.2, 5489.47, 19094.39, null],
    ["Acko General Insurance Ltd", 1, 880.2, 1116.72, 2217.28, 0.35], ["Previous Year", 0, 742.62, 805.01, 1641.02, null],
    [" Niva bupa health insurance company limited", 0, 0, 6166.73, 6243.64, 0.27], ["Previous Year", 0, 0, 4836.21, 4900.77, null],
    ["Industry Total", 1, 76332.14, 105646.12, 243123.9, 0.1], ["Previous Year Sub Total", 1, 68313.11, 88127.07, 221527.74, null],
  ];

  it("reads the year so far by segment, with last year's row under each insurer", () => {
    const rows = parseGeneralPremium({ month: "2026-11-01", grid: grid("November 2026 (PROVISIONAL) IN FY 2026-27") });
    expect(find(rows, "ICICIGI", "general_premium")).toEqual(["2026-11-01", 20_391.33, 19_094.39]);
    expect(find(rows, "ICICIGI", "general_motor")).toEqual(["2026-11-01", 8082.99, 7301.2]);
    expect(find(rows, "NIVABUPA", "general_health")).toEqual(["2026-11-01", 6166.73, 4836.21]);
    expect(find(rows, INDUSTRY, "general_premium")).toEqual(["2026-11-01", 243_123.9, 221_527.74]);
  });
  it("goes by the file's month when its title names another, as October 2026's did", () => {
    const rows = parseGeneralPremium({ month: "2026-10-01", grid: grid("September 2026 (PROVISIONAL) IN FY 2026-27") });
    expect(find(rows, "ICICIGI", "general_premium")?.[0]).toBe("2026-10-01");
  });
  it("refuses a file from another financial year", () => {
    expect(parseGeneralPremium({ month: "2026-04-01", grid: grid("March 2026 IN FY 2025-26") })).toEqual([]);
    expect(parseGeneralPremium({ month: "2026-03-01", grid: grid("March 2026 IN FY 2025-26") })).not.toEqual([]);
  });
});

describe("Reserve Bank card statistics", () => {
  const numbers = Array.from({ length: 26 }, (_, i) => i + 1);
  const bank = (n: number, name: string, cards: number, shops: number, online: number) => [n, name, ...numbers.map((c) => ({ 7: cards, 10: shops, 12: online })[c] ?? 0)];
  const page = (labels = ["ATMs &amp; CRMs", "PoS", "Micro ATMs", "Bharat QR Codes", "UPI QR Codes", "Credit Cards", "Debit Cards"]) =>
    `<p>ATM, Acceptance Infrastructure and Card Statistics for the Month of October 2026</p>${table([labels, ["", "", ...numbers],
      ["Public Sector Banks"], bank(10, "STATE BANK OF INDIA", 23_421_281, 200_000, 100_000), bank(20, "HDFC BANK LTD", 27_432_415, 247_260_660, 453_887_611), bank(41, "CITI BANK", 1_000, 10_000, 0), bank(50, "NSDL PAYMENTS BANK", 0, 0, 0)])}`;

  it("reads cards and spending in crore, giving State Bank's cards to the listed SBI Card", () => {
    const rows = parseCardStatistics(page());
    expect(find(rows, "SBICARD", "cards")).toEqual(["2026-10-01", 23_421_281, null]);
    expect(find(rows, "HDFCBANK", "card_spend")).toEqual(["2026-10-01", 70_114.83, null]);
    expect(find(rows, INDUSTRY, "cards")?.[1]).toBe(23_421_281 + 27_432_415 + 1_000);
    expect(rows.some((r) => r.symbol === "SBIN")).toBe(false);
  });
  it("refuses a table whose columns have moved", () => {
    expect(parseCardStatistics(page(["ATMs &amp; CRMs", "PoS", "Micro ATMs", "UPI QR Codes", "Credit Cards", "Debit Cards"]))).toEqual([]);
  });
});

describe("fund house averages", () => {
  const house = (name: string, lakh: number) => ({ MutualFundName: name, averageAUM: { average_aum_excluding_domestic_including_overseas: lakh, average_aum_fund_of_funds_domestic: 5 } });
  it("dates a quarter by its last month and turns lakh into crore", () => {
    const rows = parseFundAssets({ selectedPeriod: "July - September 2026", data: [house("HDFC Mutual Fund", 96_907_595), house("Abakkus Mutual Fund", 1_010_080.16)] });
    expect(find(rows, "HDFCAMC", "aum")).toEqual(["2026-09-01", 969_075.95, null]);
    expect(find(rows, INDUSTRY, "aum")?.[1]).toBeCloseTo(979_176.75);
  });
  it("gives nothing for an empty or refused answer", () => {
    for (const bad of [null, {}, { selectedPeriod: "Too Many Requests", data: [] }, { selectedPeriod: "July - September 2026", data: "x" }]) expect(parseFundAssets(bad)).toEqual([]);
  });
});

it("adds new months to stored ones, a newer report replacing the same month", () => {
  const row = (points: Indicator["points"]): Indicator => ({ symbol: "LICI", metric: "life_premium", points });
  expect(mergeIndicators([row([["2026-10-01", 1, null], ["2026-11-01", 2, null]])], [row([["2026-11-01", 3, 1]]), row([["2026-09-01", 9, null]])]))
    .toEqual([row([["2026-09-01", 9, null], ["2026-10-01", 1, null], ["2026-11-01", 3, 1]])]);
});
