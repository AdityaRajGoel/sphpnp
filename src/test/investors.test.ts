import { describe, expect, it } from "vitest";
import { INVESTORS, investorReport, loadInvestor, nameKey, newestForms, parseTable, tableFile, tickerOf, tickersByName } from "../../supabase/functions/_shared/investors";

const line = (name: string, cusip: string, value: number, shares: number, extra = "", ns = "") =>
  `<${ns}infoTable><${ns}nameOfIssuer>${name}</${ns}nameOfIssuer><${ns}titleOfClass>COM</${ns}titleOfClass><${ns}cusip>${cusip}</${ns}cusip><${ns}value>${value}</${ns}value><${ns}shrsOrPrnAmt><${ns}sshPrnamt>${shares}</${ns}sshPrnamt><${ns}sshPrnamtType>SH</${ns}sshPrnamtType></${ns}shrsOrPrnAmt>${extra}</${ns}infoTable>`;
const now = parseTable([line("APPLE INC", "037833100", 600, 2), line("APPLE INC", "037833100", 300, 1), line("AT&amp;T INC", "00206R102", 50, 5), line("NEWCO", "111111111", 40, 4), line("SPLIT CO", "222222222", 1000, 100), line("TESLA INC", "88160R101", 999, 9, "<putCall>Put</putCall>")].join(""));
const before = parseTable([line("APPLE INC", "037833100", 1000, 4, "", "ns1:"), line("AT&amp;T INC", "00206R102", 50, 5, "", "ns1:"), line("GONE CORP", "333333333", 70, 7, "", "ns1:"), line("SPLIT CO", "222222222", 950, 10, "", "ns1:")].join("\n"));
const NOBODY = tickersByName(null);
const form = { quarter: "2026-09-30", filed: "2026-11-14", accession: "0001-26-2" };
const earlier = { form: { quarter: "2026-06-30", filed: "2026-08-14", accession: "0001-26-1" }, table: before };

describe("an investor's quarterly form", () => {
  it("decodes a name once", () => {
    expect([...parseTable(line("A &amp;lt; B CORP", "9", 5, 1)).positions.values()][0].issuer).toBe("A &lt; B CORP");
  });
  const report = investorReport(form, now, earlier, tickersByName({ fields: ["cik", "name", "ticker", "exchange"], data: [[1, "Apple Inc.", "AAPL", "Nasdaq"], [2, "AT&T INC.", "T", "NYSE"], [2, "AT&T INC.", "T-PA", "NYSE"]] }), (n) => n)!;
  it("adds up a security's lines, whatever prefix the file uses", () => {
    expect(report.holdings.find((h) => h.name === "APPLE INC")).toMatchObject({ symbol: "AAPL", value: 900, shares: 3, change: -25, isNew: false });
    expect(report.holdings.find((h) => h.name === "AT&T INC")).toMatchObject({ symbol: "T", change: 0 });
  });
  it("counts options apart, since the form gives the shares behind them", () => {
    expect(report).toMatchObject({ options: 1, count: 4, value: 1990, valueBefore: 2070 });
  });
  it("says what is new and what is gone", () => {
    expect(report.bought.map((h) => h.name)).toEqual(["NEWCO"]);
    expect(report.sold).toEqual([{ name: "GONE CORP", symbol: null, valueBefore: 70 }]);
  });
  it("does not take a share split for buying", () => expect(report.holdings.find((h) => h.name === "SPLIT CO")?.change).toBe(0));
  it("does not call everything new when there is no earlier form", () => {
    const alone = investorReport(form, now, null, NOBODY, (n) => n)!;
    expect(alone.bought).toEqual([]);
    expect(alone.valueBefore).toBeNull();
  });
  it("is null for an empty table and for one that keeps its holdings confidential", () => {
    expect(investorReport(form, parseTable("<html>"), null, NOBODY, (n) => n)).toBeNull();
    expect(investorReport(form, parseTable(line("NA", "000000000", 0, 0)), null, NOBODY, (n) => n)).toBeNull();
  });
});

describe("finding the form", () => {
  it("takes the original for each of the last two quarters, not an amendment", () => {
    const recent = { form: ["13F-HR/A", "13F-HR", "4", "13F-HR", "13F-HR"], reportDate: ["2026-09-30", "2026-09-30", "", "2026-06-30", "2026-03-31"], filingDate: ["2026-12-01", "2026-11-14", "2026-10-01", "2026-08-14", "2026-05-15"], accessionNumber: ["a", "b", "c", "d", "e"] };
    expect(newestForms({ filings: { recent } }).map((f) => f.accession)).toEqual(["b", "d"]);
    expect(newestForms(null)).toEqual([]);
  });
  it("finds the table beside the cover page", () => {
    expect(tableFile({ directory: { item: [{ name: "primary_doc.xml" }, { name: "x.txt" }, { name: "form13f.xml" }] } })).toBe("form13f.xml");
    expect(tableFile({})).toBeNull();
  });
  it("matches the form's short names to the regulator's list", () => {
    expect(nameKey("OCCIDENTAL PETE CORP")).toBe(nameKey("OCCIDENTAL PETROLEUM CORP /DE/"));
    expect(nameKey("AMAZON COM INC")).toBe(nameKey("AMAZON.COM INC"));
  });
  it("matches a name the form cut short, but not one that several companies start with", () => {
    const list = tickersByName({ fields: ["name", "ticker"], data: [["TAIWAN SEMICONDUCTOR MANUFACTURING CO LTD", "TSM"], ["SCHWAB CHARLES CORP", "SCHW"], ["First Horizon Bank Corp", "AAA"], ["First Horizon Bankshares", "BBB"], ["UNION PACIFIC CORP", "UNP"], ["HORTON D R INC /DE/", "DHI"], ["Air Products & Chemicals, Inc.", "APD"]] });
    expect(tickerOf("TAIWAN SEMICONDUCTOR MANUFAC", list)).toBe("TSM");
    expect(tickerOf("CHARLES SCHWAB CORP (THE)", list)).toBe("SCHW");
    expect(tickerOf("FIRST HORIZON BANK HOLDINGS", list)).toBeNull();
    expect(tickerOf("FIRST HORIZON", list)).toBeNull();
    expect(tickerOf("UNION PAC CORP", list)).toBe("UNP");
    expect(tickerOf("D R HORTON INC", list)).toBe("DHI");
    expect(tickerOf("AIR PRODUCTS AND CHEMICALS I", list)).toBe("APD");
    expect(tickerOf("ISHARES TR", list)).toBeNull();
  });
  it("reads a form still written in thousands of dollars", () => {
    const table = parseTable([line("APPLE INC", "1", 500, 2000), line("COCA COLA CO", "2", 70, 1000), line("PENNY CO", "3", 1, 9)].join(""));
    expect([...table.positions.values()].map((p) => p.value)).toEqual([500_000, 70_000, 1000]);
  });
  it("lists each investor once", () => expect(new Set(INVESTORS.map((i) => i.slug)).size).toBe(INVESTORS.length));
});

describe("reading an investor", () => {
  const submissions = { filings: { recent: { form: ["13F-HR", "13F-HR"], reportDate: ["2026-09-30", "2026-06-30"], filingDate: ["2026-11-14", "2026-08-14"], accessionNumber: ["0001-26-2", "0001-26-1"] } } };
  const asked: string[] = [];
  const read = {
    json: async (url: string) => { asked.push(url); return url.includes("submissions") ? submissions : { directory: { item: [{ name: "table.xml" }] } }; },
    text: async (url: string) => { asked.push(url); return line("APPLE INC", "037833100", url.includes("0001262") ? 900 : 1000, 3); },
  };
  it("reads both quarters, and stops at the list when nothing is new", async () => {
    expect(await loadInvestor(INVESTORS[0], null, read, NOBODY, (n) => n)).toMatchObject({ quarter: "2026-09-30", before: "2026-06-30", value: 900, valueBefore: 1000 });
    asked.length = 0;
    expect(await loadInvestor(INVESTORS[0], "0001-26-2", read, NOBODY, (n) => n)).toBeNull();
    expect(asked).toHaveLength(1);
  });
});
