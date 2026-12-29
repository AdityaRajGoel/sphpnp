import { describe, expect, it } from "vitest";
import { fundFilers, fundFiling, fundFileUrl, fundReports, markOf, seriesIn } from "../../supabase/functions/_shared/fund-filings";

type Line = { pct: string; kind?: string; issuer?: string; country?: string; currency?: string; due?: string; rate?: string; profile?: string; other?: string };
/** One line of a fund's report as the regulator publishes it. An invented fund. */
const line = ({ pct, kind = "EC", issuer = "CORP", country = "US", currency = "USD", due, rate, profile = "Long", other = "x" }: Line) => `
  <invstOrSec><name>Sample Corp</name><title>Sample</title><balance>10</balance><units>NS</units>
    ${currency === "USD" ? "<curCd>USD</curCd>" : `<currencyConditional curCd="${currency}" exchangeRt="83.1"/>`}
    <valUSD>1000</valUSD><pctVal>${pct}</pctVal><payoffProfile>${profile}</payoffProfile>
    ${kind === "OTHER" ? `<assetConditional desc="${other}" assetCat="OTHER"/>` : `<assetCat>${kind}</assetCat>`}<issuerCat>${issuer}</issuerCat><invCountry>${country}</invCountry>
    ${due ? `<debtSec><maturityDt>${due}</maturityDt><couponKind>${rate ? "Fixed" : "None"}</couponKind><annualizedRt>${rate ?? "0"}</annualizedRt></debtSec>` : ""}
  </invstOrSec>`;
const FLOWS = '<mon1Flow redemption="100.4" reinvestment="0.00" sales="250.2"/><mon2Flow redemption="300" reinvestment="5" sales="200"/><mon3Flow redemption="0" reinvestment="0" sales="N/A"/>';
const report = (lines: Line[], flows = FLOWS) => `<edgarSubmission><formData><genInfo><seriesName>Sample</seriesName><seriesId>S000000001</seriesId><repPdEnd>2027-03-31</repPdEnd><repPdDate>2026-09-30</repPdDate></genInfo>
  <fundInfo><totAssets>1010.5</totAssets><netAssets>1000.5</netAssets><returnInfo>${flows}</returnInfo></fundInfo><invstOrSecs>${lines.map(line).join("")}</invstOrSecs></formData></edgarSubmission>`;
const read = (lines: Line[], flows?: string) => fundFiling(report(lines, flows), "0000000001-26-000001", "https://www.sec.gov/a");

describe("what a US-listed fund reports about itself", () => {
  it("counts what it holds and says where, without parked cash, collateral and hedges", () => {
    const filing = read([{ pct: "40", country: "IN", currency: "INR" }, { pct: "35.5", country: "KY", currency: "HKD" }, { pct: "20.25", country: "IN", currency: "INR" }, { pct: "2", country: "XX", currency: "INR" }, { pct: "1", country: "N/A", currency: "INR" }, { pct: "3", kind: "STIV" }, { pct: "1", kind: "OTHER" }, { pct: "0.4", kind: "DFE" }, { pct: "-0.2" }]);
    expect(filing).toMatchObject({ date: "2026-09-30", assets: 1001, count: 5, topTen: 98.75, bonds: null });
    expect(filing?.countries).toEqual([{ key: "IN", pct: 60.25 }, { key: "KY", pct: 35.5 }]);
    expect(filing?.currencies).toEqual([{ key: "INR", pct: 63.25 }, { key: "HKD", pct: 35.5 }]);
  });
  it("counts shares held as receipts, which some funds file under other things", () => {
    const filing = read([{ pct: "60", country: "TH", currency: "THB", kind: "OTHER", other: "DEPOSITORY RECEIPT" }, { pct: "39", country: "TH", currency: "THB" }, { pct: "0.2", country: "TH", currency: "THB", kind: "OTHER", other: "currency" }]);
    expect(filing).toMatchObject({ count: 2, topTen: 99, countries: [{ key: "TH", pct: 99 }] });
  });
  it("counts government bills filed as short-term holdings, but not a cash fund or a bank deposit", () => {
    const filing = read([{ pct: "60", kind: "STIV", issuer: "UST", due: "2026-10-20" }, { pct: "39.5", kind: "STIV", issuer: "UST", due: "2026-11-24" }, { pct: "0.9", kind: "STIV", issuer: "RF" }, { pct: "0.3", kind: "STIV", issuer: "CORP", due: "2026-10-01" }]);
    expect(filing).toMatchObject({ count: 2, topTen: 99.5, bonds: { kinds: [{ key: "treasury", pct: 99.5 }], due: [{ key: "under-1", pct: 99.5 }], coupon: null } });
  });
  it("adds up only the ten largest for the top ten", () => {
    expect(read(Array.from({ length: 12 }, (_, i) => ({ pct: String(i + 1) })))?.topTen).toBe(75);
  });
  it("groups a bond fund by who borrowed and when it is due, with the interest its bonds pay", () => {
    const filing = read([
      { pct: "50", kind: "DBT", issuer: "UST", due: "2028-06-30", rate: "4" }, { pct: "25", kind: "DBT", issuer: "CORP", due: "2050-01-01", rate: "7" },
      { pct: "15", kind: "ABS-MBS", issuer: "USGSE", due: "2055-01-01", rate: "3" }, { pct: "10", kind: "DBT", issuer: "UST", due: "2026-12-15" },
    ]);
    expect(filing?.bonds?.kinds).toEqual([{ key: "treasury", pct: 60 }, { key: "company", pct: 25 }, { key: "mortgage", pct: 15 }]);
    expect(filing?.bonds?.due).toEqual([{ key: "under-1", pct: 10 }, { key: "1-3", pct: 50 }, { key: "over-20", pct: 40 }]);
    expect(filing?.bonds?.coupon).toBe(4.67);
  });
  it("gives the money in and out by month, oldest first, and leaves out a month without figures", () => {
    expect(read([{ pct: "99" }])?.months).toEqual([{ month: "2026-07-01", in: 250, out: 100 }, { month: "2026-08-01", in: 205, out: 300 }]);
    expect(read([{ pct: "99" }], "")?.months).toEqual([]);
  });
  it("knows a fund that files under a trust, one that files alone, and one it cannot find", () => {
    const funds = { data: [[36405, "S000002839", "C000092055", "VOO"]] };
    expect(fundFilers(["VOO", "SPY", "NONE"], funds, new Map([["SPY", 884394], ["VOO", 1]]))).toEqual([{ cik: 36405, series: "S000002839", symbol: "VOO" }, { cik: 884394, series: null, symbol: "SPY" }]);
    expect(fundFilers(["VOO"], null, new Map())).toEqual([]);
  });
  it("is nothing without holdings or a date", () => {
    expect(read([])).toBeNull();
    expect(fundFiling("<html>busy</html>", "a", "b")).toBeNull();
  });
  it("finds a filer's fund reports, and which fund each is about", () => {
    const list = { filings: { recent: { form: ["NPORT-P", "NPORT-P", "497", "NPORT-P"], filingDate: ["2026-11-28", "2026-11-28", "2026-11-01", "2026-05-01"], reportDate: ["2026-09-30", "2026-09-30", "", "2026-03-31"], accessionNumber: ["0001-26-5", "0001-26-4", "0001-26-2", "0001-26-1"] } } };
    const [first, second, ...rest] = fundReports(list, "2026-08-01");
    expect([first, second, rest]).toEqual([{ accession: "0001-26-4", date: "2026-09-30", filed: "2026-11-28" }, { accession: "0001-26-5", date: "2026-09-30", filed: "2026-11-28" }, []]);
    expect(fundReports(list, markOf(first))).toEqual([second]);
    expect(fundReports(null, "2026-08-01")).toEqual([]);
    expect(seriesIn(report([]).slice(0, 200))).toBe("S000000001");
    expect(seriesIn("<html>")).toBeNull();
    expect(fundFileUrl(36405, "0000036405-26-000123")).toBe("https://www.sec.gov/Archives/edgar/data/36405/000003640526000123/primary_doc.xml");
  });
});
