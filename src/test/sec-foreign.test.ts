import { describe, expect, it } from "vitest";
import { foreignCandidates, isTheSameCompany } from "../../supabase/functions/_shared/sec-foreign";
import { parseFilings } from "../../supabase/functions/_shared/sec-filings";

const list = (...rows: [number, string][]) => ({ fields: ["cik", "name", "ticker", "exchange"], data: rows.map(([cik, name]) => [cik, name, "X", "NYSE"]) });
const ours = (symbol: string, market: string, name: string) => ({ symbol, market, name });

describe("finding a foreign company among those that report to the US regulator", () => {
  it("matches the name without its legal form, the state after it and a former share class", () => {
    const found = foreignCandidates([ours("RIO.L", "uk", "Rio Tinto"), ours("7203.T", "japan", "Toyota Motor"), ours("BMO.TO", "canada", "Bank of Montreal"), ours("BIMBOA.MX", "mexico", "Grupo Bimbo")], list([863064, "RIO TINTO PLC"], [1094517, "TOYOTA MOTOR CORP/"], [927971, "BANK OF MONTREAL /CAN/"], [1435771, "Grupo Bimbo SAB de CV"]));
    expect(found).toEqual([{ symbol: "RIO.L", market: "uk", cik: 863064 }, { symbol: "7203.T", market: "japan", cik: 1094517 }, { symbol: "BMO.TO", market: "canada", cik: 927971 }, { symbol: "BIMBOA.MX", market: "mexico", cik: 1435771 }]);
  });
  it("leaves out certificates a bank registered, which come with no reports", () => {
    expect(foreignCandidates([ours("ADYEN.AS", "netherlands", "Adyen")], list([1788707, "Adyen N.V./ADR"], [1, "Adyen NV / ADR"]))).toEqual([]);
  });
  it("leaves out a name that fits two filers, and one with nothing left but its legal form", () => {
    expect(foreignCandidates([ours("271560.KS", "south-korea", "Orion")], list([1402829, "Orion Group Holdings Inc"], [1609804, "Orion S.A."]))).toEqual([]);
    expect(foreignCandidates([ours("X.L", "uk", "The Group Plc")], list([5, "Holdings Ltd"]))).toEqual([]);
  });
  it("does not take a group for the company it shares a name with", () => {
    expect(foreignCandidates([ours("FERGR.AS", "netherlands", "Ferrari Group"), ours("RACE.MI", "italy", "Ferrari")], list([1648416, "Ferrari N.V."])).map((c) => c.symbol)).toEqual(["RACE.MI"]);
    expect(foreignCandidates([ours("VOD.L", "uk", "Vodafone")], list([839923, "VODAFONE GROUP PUBLIC LTD CO"]))).toHaveLength(1);
  });
  it("takes one filer that has several tickers once", () => {
    expect(foreignCandidates([ours("SHEL.L", "uk", "Shell")], list([1306965, "Shell plc"], [1306965, "Shell plc"]))).toHaveLength(1);
  });
  it("knows which of two companies called Rio Tinto is listed where", () => {
    const found = foreignCandidates([ours("RIO.L", "uk", "Rio Tinto"), ours("RIO.AX", "australia", "Rio Tinto Group")], list([863064, "RIO TINTO PLC"], [887028, "RIO TINTO LTD"]));
    expect(found.map((c) => c.cik)).toEqual([863064, 887028]);
  });
  it("is nothing when the list is not a list", () => { expect(foreignCandidates([ours("RIO.L", "uk", "Rio Tinto")], null)).toEqual([]); });
});

describe("making sure it is the same company", () => {
  const filed = (form: string, date = "2026-03-20", over: object = {}) => ({ stateOfIncorporationDescription: "", addresses: { business: { stateOrCountryDescription: "" } }, filings: { recent: { form: [form], filingDate: [date], accessionNumber: ["0001-26-1"], primaryDocument: ["a.htm"] } }, ...over });
  const TODAY = "2026-12-29";
  it("takes a filer of the foreign companies' yearly report", () => {
    expect(isTheSameCompany(filed("20-F"), "uk", TODAY)).toBe(true);
    expect(isTheSameCompany(filed("40-F"), "canada", TODAY)).toBe(true);
  });
  it("takes a filer of the American report only when it is at home in that market", () => {
    expect(isTheSameCompany(filed("10-K", undefined, { stateOfIncorporationDescription: "DE" }), "france", TODAY)).toBe(false);
    expect(isTheSameCompany(filed("10-K", undefined, { stateOfIncorporationDescription: "Ontario, Canada" }), "canada", TODAY)).toBe(true);
    expect(isTheSameCompany(filed("10-K", undefined, { addresses: { business: { stateOrCountryDescription: "United Kingdom" } } }), "uk", TODAY)).toBe(true);
    expect(isTheSameCompany(filed("10-K", undefined, { stateOfIncorporationDescription: "Korea, Republic of" }), "south-korea", TODAY)).toBe(true);
  });
  it("refuses one that stopped reporting, or never did", () => {
    expect(isTheSameCompany(filed("20-F", "2024-03-20"), "uk", TODAY)).toBe(false);
    expect(isTheSameCompany(filed("6-K"), "uk", TODAY)).toBe(false);
    expect(isTheSameCompany(null, "uk", TODAY)).toBe(false);
  });
});

describe("a foreign company's filings", () => {
  it("does not let daily notices push out everything else", () => {
    const form = [...Array.from({ length: 60 }, () => "6-K"), "20-F"], json = { filings: { recent: { form, filingDate: form.map(() => "2026-03-20"), accessionNumber: form.map((_, i) => `0001-26-${i}`), primaryDocument: form.map(() => "a.htm"), items: [] } } };
    const kept = parseFilings(json, 1);
    expect(kept.filter((f) => f.form === "6-K")).toHaveLength(8);
    expect(kept.at(-1)?.form).toBe("20-F");
  });
});
