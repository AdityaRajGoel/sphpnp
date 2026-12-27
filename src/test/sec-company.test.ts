import { describe, expect, it } from "vitest";
import { allNumbers, frameUrls, longRecords, parseFrame, type Frame } from "../../supabase/functions/_shared/sec-accounts";
import { companyNumbers, parseFilings } from "../../supabase/functions/_shared/sec-filings";
import { filingTitle, yearlyLinks } from "@/lib/sec-company";

const ACME = 1001, BANK = 1002;
const M = 1e6;
/** One year's figure of one concept, for the companies named. */
const frame = (tag: string, year: number, values: Record<number, number>, end = `${year}-12-31`): Frame => ({ tag, values: new Map(Object.entries(values).map(([cik, val]) => [Number(cik), { end, val }])) });
const years = [2021, 2022, 2023];

describe("long accounts from the SEC", () => {
  it("asks for each concept and year once", () => {
    const urls = frameUrls(2024, 2025);
    expect(new Set(urls.map((u) => u.url)).size).toBe(urls.length);
    expect(urls[0].url).toMatch(/^https:\/\/data\.sec\.gov\/api\/xbrl\/frames\/us-gaap\/\w+\/USD\/CY2024\.json$/);
  });

  it("keeps only the companies wanted, and nothing from a broken answer", () => {
    const body = { data: [{ cik: ACME, end: "2023-12-31", val: 5 * M }, { cik: 9, end: "2023-12-31", val: 1 }, { cik: BANK, end: null, val: 3 }] };
    expect([...parseFrame("Revenues", body, new Set([ACME, BANK])).values]).toEqual([[ACME, { end: "2023-12-31", val: 5 * M }]]);
    expect(parseFrame("Revenues", "<html>", new Set([ACME])).values.size).toBe(0);
  });

  it("joins a concept that was renamed part-way, oldest year first", () => {
    const frames = [
      frame("SalesRevenueNet", 2021, { [ACME]: 100 * M }), frame("RevenueFromContractWithCustomerExcludingAssessedTax", 2022, { [ACME]: 110 * M }),
      frame("RevenueFromContractWithCustomerExcludingAssessedTax", 2023, { [ACME]: 120 * M }), ...years.map((y) => frame("NetIncomeLoss", y, { [ACME]: 10 * M })),
      frame("PaymentsForRepurchaseOfCommonStock", 2023, { [ACME]: 4 * M }),
    ];
    const [record] = longRecords(frames, new Map([["ACME", { cik: ACME, annual: [] }]]));
    expect(record.symbol).toBe("ACME");
    expect(record.years.map((y) => [y.end, y.revenue, y.net, y.buybacks])).toEqual([["2021-12-31", 100 * M, 10 * M, null], ["2022-12-31", 110 * M, 10 * M, null], ["2023-12-31", 120 * M, 10 * M, 4 * M]]);
  });

  it("does not take a small part of sales for the whole when the main concept is missing for a year", () => {
    const frames = [...years, 2020].flatMap((y) => [frame("NetIncomeLoss", y, { [ACME]: 10 * M }), frame("Revenues", y, { [ACME]: 2 * M })])
      .filter((f) => f.tag !== "Revenues" || ![...f.values.values()].some((v) => v.end.startsWith("2023")));
    const sales = [frame("SalesRevenueNet", 2020, { [ACME]: 90 * M }), frame("SalesRevenueNet", 2022, { [ACME]: 110 * M }), frame("SalesRevenueNet", 2023, { [ACME]: 120 * M })];
    expect(longRecords([...frames, ...sales], new Map([["ACME", { cik: ACME, annual: [] }]]))[0].years.map((y) => y.revenue)).toEqual([90 * M, null, 110 * M, 120 * M]);
  });

  it("joins the years a company filed under its earlier number", () => {
    const [now, before] = [1652044, 1288776];
    const frames = [2020, 2021, 2022].map((y) => frame("Revenues", y, { [before]: 50 * M })).concat([2022, 2023].map((y) => frame("Revenues", y, { [now]: 60 * M })));
    expect(allNumbers(now)).toEqual([now, before]);
    expect(longRecords(frames, new Map([["GOOGL", { cik: now, annual: [] }]]))[0].years.map((y) => y.revenue)).toEqual([50 * M, 50 * M, 60 * M, 60 * M]);
  });

  it("leaves out a twelve-month figure that ends between two year ends", () => {
    const frames = [...years.map((y) => frame("Revenues", y, { [ACME]: 100 * M })), frame("Revenues", 2024, { [ACME]: 130 * M }, "2024-09-30")];
    expect(longRecords(frames, new Map([["ACME", { cik: ACME, annual: [] }]]))[0].years.map((y) => y.end)).toEqual(["2021-12-31", "2022-12-31", "2023-12-31"]);
  });

  it("counts a year once when two concepts end it a few days apart", () => {
    const frames = years.flatMap((y) => [frame("Revenues", y, { [ACME]: 100 * M }, `${y}-09-30`), frame("NetIncomeLoss", y, { [ACME]: 10 * M }, `${y}-09-26`)]);
    expect(longRecords(frames, new Map([["ACME", { cik: ACME, annual: [] }]]))[0].years.map((y) => [y.end, y.net])).toEqual(years.map((y) => [`${y}-09-30`, 10 * M]));
  });

  it("takes the revenue concept that agrees with the accounts already held", () => {
    const frames = years.flatMap((y) => [frame("Revenues", y, { [BANK]: 90 * M }), frame("RevenueFromContractWithCustomerExcludingAssessedTax", y, { [BANK]: 30 * M }), frame("NetIncomeLoss", y, { [BANK]: 9 * M })]);
    const held = (revenue: number) => new Map([["BANK", { cik: BANK, annual: [{ end: "2023-12-31", revenue, net: 9 * M, operating_cash: null }] }]]);
    expect(longRecords(frames, held(90 * M))[0].years[0].revenue).toBe(90 * M);
    expect(longRecords(frames, held(30.5 * M))[0].years[0].revenue).toBe(30 * M);
    expect(longRecords(frames, held(55 * M))[0].years.map((y) => y.revenue)).toEqual([null, null, null]);
  });

  describe("a year that contradicts the accounts already held", () => {
    // Comfort Systems, 2025: one line of its sales filed under the name of the whole, 1.83 of 9.10 billion.
    const base = years.flatMap((y) => [frame("NetIncomeLoss", y, { [ACME]: 10 * M }), frame("Revenues", y, { [ACME]: (y === 2023 ? 20 : 100) * M })]);
    const held = new Map([["ACME", { cik: ACME, annual: years.map((y) => ({ end: `${y}-12-31`, revenue: 100 * M, net: 10 * M, operating_cash: null })) }]]);
    it("takes the other concept that bears them out", () => {
      const [record] = longRecords([...base, frame("RevenueFromContractWithCustomerExcludingAssessedTax", 2023, { [ACME]: 101 * M })], held);
      expect(record.years.map((y) => y.revenue)).toEqual([100 * M, 100 * M, 101 * M]);
    });
    it("is left out when no concept does", () => {
      expect(longRecords(base, held)[0].years.map((y) => y.revenue)).toEqual([100 * M, 100 * M, null]);
      const profits = years.flatMap((y) => [frame("Revenues", y, { [ACME]: 100 * M }), frame("NetIncomeLoss", y, { [ACME]: (y === 2022 ? 0.1 : 20) * M })]);
      const with20 = new Map([["ACME", { cik: ACME, annual: years.map((y) => ({ end: `${y}-12-31`, revenue: 100 * M, net: 20 * M, operating_cash: null })) }]]);
      expect(longRecords(profits, with20)[0].years.map((y) => y.net)).toEqual([20 * M, null, 20 * M]);
    });
    it("is left out when it was filed in millions as if in dollars, and stays when it is only small", () => {
      const cash = [2019, 2020, 2021, 2022, 2023].flatMap((y) => [frame("NetIncomeLoss", y, { [ACME]: 10 * M }), frame("Revenues", y, { [ACME]: 100 * M }), frame("NetCashProvidedByUsedInOperatingActivities", y, { [ACME]: (y === 2020 ? 0.05 : y === 2022 ? 0.00002 : 20) * M })]);
      expect(longRecords(cash, new Map([["ACME", { cik: ACME, annual: [] }]]))[0].years.map((y) => y.operating_cash)).toEqual([20 * M, 0.05 * M, 20 * M, null, 20 * M]);
    });
    it("stays when profit only counts minority owners differently", () => {
      const other = new Map([["ACME", { cik: ACME, annual: [{ end: "2021-12-31", revenue: 100 * M, net: 7 * M, operating_cash: null }, { end: "2022-12-31", revenue: 100 * M, net: 10 * M, operating_cash: null }, { end: "2023-12-31", revenue: null, net: 10 * M, operating_cash: null }] }]]);
      expect(longRecords(base, other)[0].years.map((y) => y.net)).toEqual([10 * M, 10 * M, 10 * M]);
    });
  });
  it("matches year ends that differ by a few days, and leaves out a company with too few years", () => {
    const frames = years.flatMap((y) => [frame("Revenues", y, { [ACME]: 100 * M }, `${y}-09-27`), frame("NetIncomeLoss", y, { [ACME]: 10 * M }, `${y}-09-27`)]);
    const held = new Map([["ACME", { cik: ACME, annual: [{ end: "2023-09-30", revenue: 100 * M, net: 40 * M, operating_cash: null }] }]]);
    expect(longRecords(frames, held)[0].years.map((y) => [y.revenue, y.net])).toEqual(years.map(() => [100 * M, null]));
    expect(longRecords(frames.slice(0, 2), held)).toEqual([]);
  });
});

describe("filings at the SEC", () => {
  const recent = {
    form: ["8-K", "4", "10-K", "SC 13G", "10-Q/A"], filingDate: ["2026-12-01", "2026-11-30", "2026-10-30", "2026-10-02", "2026-08-01"], items: ["2.02,9.01", "", "", "", ""],
    accessionNumber: ["0001001-26-000009", "0001001-26-000008", "0001001-26-000007", "0001001-26-000006", "0001001-26-000005"], primaryDocument: ["a.htm", "b.xml", "annual.htm", "c.htm", ""],
  };

  it("finds each company's number by its ticker", () => {
    const numbers = companyNumbers({ fields: ["cik", "name", "ticker", "exchange"], data: [[ACME, "Acme Inc", "ACME", "NYSE"], [BANK, "Bank", "BNK-B", "NYSE"], ["x", "Bad", "BAD", null]] });
    expect([...numbers]).toEqual([["ACME", ACME], ["BNK-B", BANK]]);
    expect(companyNumbers(null).size).toBe(0);
  });

  it("keeps the reports and announcements, with a link to each", () => {
    expect(parseFilings({ filings: { recent } }, ACME)).toEqual([
      { form: "8-K", date: "2026-12-01", items: ["2.02", "9.01"], url: "https://www.sec.gov/Archives/edgar/data/1001/000100126000009/a.htm" },
      { form: "10-K", date: "2026-10-30", items: [], url: "https://www.sec.gov/Archives/edgar/data/1001/000100126000007/annual.htm" },
      { form: "10-Q/A", date: "2026-08-01", items: [], url: "https://www.sec.gov/Archives/edgar/data/1001/000100126000005/" },
    ]);
    expect(parseFilings({}, ACME)).toEqual([]);
  });

  it("says in plain words what each one is about", () => {
    const [announcement, yearly, amended] = parseFilings({ filings: { recent } }, ACME);
    expect(filingTitle(announcement)).toBe("Results announced");
    expect(filingTitle(yearly)).toBe("Yearly report");
    expect(filingTitle(amended)).toBe("Quarterly report, amended");
    expect(filingTitle({ ...announcement, items: ["5.02", "1.01", "9.01"] })).toBe("Change of director or senior officer; major agreement signed");
    expect(filingTitle({ ...announcement, items: ["9.01"] })).toBe("Company announcement");
  });

  it("lists the yearly reports on their own", () => {
    expect(yearlyLinks(parseFilings({ filings: { recent } }, ACME)).map((f) => f.date)).toEqual(["2026-10-30"]);
  });
});
