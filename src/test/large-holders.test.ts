import { describe, expect, it } from "vitest";
import { classifyHolder } from "../../supabase/functions/_shared/large-holder-names";
import { parseLargeHolderRow, parseLargeHolders, weekWindows } from "../../supabase/functions/_shared/large-holders";

const row = (over: Record<string, unknown> = {}) => ({
  acqSaleType: "Acquisition", acquirerDate: "10-DEC-2026 to 12-DEC-2026", acquirerName: "Nirani Holdings Private Limited",
  acquisitionMode: "Open Market", application_no: "183892", attachement: "https://nsearchives.nseindia.in/corporate/Dis10_1.zip",
  company: "TruAlt Bioenergy Limited", noOfShareAcq: "1767520", noOfShareAft: "62266170", noOfShareSale: null, promoterType: "Y",
  regType: "Reg29(2)", symbol: "TRUALT", timestamp: "29-Dec-2026 09:12", totAcqShare: "2.06", totAftShare: "72.61", totSaleShare: null, ...over,
});

describe("classifyHolder", () => {
  it.each([
    "Aman Baid", "Aman Baid along with PAC", "Harish Chandra Gupta HUF", "Mr. Pawan Kumar Garg", "B SARAVANAN", "Signet Industries",
    "Neomile Growth Fund - Series I, Neomile Corporate Advisory Ltd, Kiran Rupareliya", "Piyush Jashbhai Patel, Sanjay Patel Holdings Pvt Ltd",
    "Anil Dhanpat Agrawal and Kridhan Infrastructure Private Limited", "Navdeep Goyal with Holdings with Shubharangana Goyal",
    "Mugi Constructions Pvt. Ltd. Karta, Aman Sonthalia & Sons HUF", "Ashok Shah and ABC Holdings Limited",
    "TARUN DHIR (Partner of M/s Arun Enterprises)", "XYZ Investments and Ramesh Patel", "ABC Capital & Anil Shah", "Sidharth Sethi (Donor)",
  ])("keeps no name for %s", (name) => expect(classifyHolder(name)).toEqual({ kind: "person", name: null }));

  it.each([
    "Amer nvestments {Delhi) Limited", "Aktiebolaget SKF", "BlackRock, Inc.", "JPMorgan Chase Bank, N.A.", "Gandhar Coal and Mines Private Limited",
    "Gopal Sponge and Power Private Limited", "Siemens Energy Finance B.V.", "SMALLCAP World Fund, Inc.", "Essar Shipping Mauritius Holdings Limited, Mauritius",
    "IndusInd International Holdings Limited and IndusInd Limited", "Life Insurance Corporation of India", "Hongkong and shanghai Banking Corproration ltd",
    "Pilani Investment and Industries Corporation Limited", "Authum Investment & Infrastructure Limited", "Odd & Even Traders & Finance Ltd", "Monetary Authority Of SIngapore",
  ])("names %s", (name) => {
    const out = classifyHolder(name);
    expect(["person", "family_trust"]).not.toContain(out.kind);
    expect(out.name).toBe(name);
  });

  it("does not name a family trust", () => {
    expect(classifyHolder("2015 Grover Family Trust")).toEqual({ kind: "family_trust", name: null });
    expect(classifyHolder("Vardhman Patni Trust")).toEqual({ kind: "family_trust", name: null });
  });

  it("names the government and drops the office it acts through", () => {
    expect(classifyHolder("President of India, acting through the Ministry of Steel")).toEqual({ kind: "government", name: "President of India" });
  });

  it("drops brackets that could name people, however they nest", () => {
    expect(classifyHolder("HDFC Capital Fund-1 (through its trustee, Vistra (ITCL) India Limited").name).toBe("HDFC Capital Fund-1");
    expect(classifyHolder("ABC Limited (represented by Anil Shah)").name).toBe("ABC Limited");
  });

  it("keeps the company and says it filed with others", () => {
    expect(classifyHolder("Oswal Holding Private Limited along with pac").name).toBe("Oswal Holding Private Limited along with PACs");
  });
});

describe("parseLargeHolderRow", () => {
  it("reads a purchase, with India time", () => {
    expect(parseLargeHolderRow(row())).toMatchObject({
      side: "bought", shares: 1767520, pct: 2.06, pct_after: 72.61, promoter: true,
      from_date: "2026-12-10", to_date: "2026-12-12", filed_at: "2026-12-29T09:12:00+05:30",
    });
  });

  it("takes the figures of the side that moved", () => {
    const sale = parseLargeHolderRow(row({ acqSaleType: "Both", noOfShareAcq: null, totAcqShare: null, noOfShareSale: "1581430", totSaleShare: "4.53", totAftShare: "0", noOfShareAft: "0" }));
    expect(sale).toMatchObject({ side: "sold", shares: 1581430, pct: 4.53, pct_after: 0, shares_after: 0 });
    const both = parseLargeHolderRow(row({ acqSaleType: "Both", noOfShareSale: "5", totSaleShare: "0.01" }));
    expect(both).toMatchObject({ side: "both", shares: null, pct: null });
  });

  it("leaves out figures that cannot be", () => {
    expect(parseLargeHolderRow(row({ totAftShare: "413.13" }))?.pct_after).toBeNull();
    expect(parseLargeHolderRow(row({ totAcqShare: "-", promoterType: null }))).toMatchObject({ pct: null, promoter: null });
  });

  it("never carries a person's name, not even in the file name", () => {
    const out = parseLargeHolderRow(row({ acquirerName: "Sanjay Goenka", attachement: "https://nsearchives.nseindia.in/corporate/GOENKA_1.pdf", remarks: "Sanjay" }));
    expect(out).toMatchObject({ holder: null, holder_kind: "person", document_url: null });
    expect(JSON.stringify(out).toLowerCase()).not.toContain("sanjay");
  });

  it("links an unnamed holder's file only when its name says nothing about anyone", () => {
    const url = (file: string) => parseLargeHolderRow(row({ acquirerName: "Sanjay Goenka", attachement: `https://nsearchives.nseindia.in/corporate/${file}` }))?.document_url;
    expect(url("Dis4_12282026172201_54855.zip")).toContain("Dis4_");
    expect(url("TRUALT_12282026.zip")).toContain("TRUALT_");
    expect(url("SIDDHARTH_12282026.zip")).toBeNull();
  });

  it("refuses rows that lack who or when", () => {
    expect(parseLargeHolderRow(row({ timestamp: "-", sysTime: null }))).toBeNull();
    expect(parseLargeHolderRow(row({ acquirerName: "" }))).toBeNull();
    expect(parseLargeHolderRow(null)).toBeNull();
  });
});

describe("parseLargeHolders", () => {
  it("counts bad rows and fails on an empty or wrong answer", () => {
    expect(parseLargeHolders({ data: [row(), row({ symbol: null })] })).toMatchObject({ skipped: 1 });
    expect(() => parseLargeHolders({ data: [] })).toThrow(/no rows/);
    expect(() => parseLargeHolders("<html>")).toThrow();
    expect(() => parseLargeHolders({ data: [{}] })).toThrow(/none of 1/);
  });
});

describe("weekWindows", () => {
  it("covers the last ten days in full weeks", () => {
    expect(weekWindows("2026-12-21", "2026-12-30")).toEqual([["2026-12-21", "2026-12-27"], ["2026-12-24", "2026-12-30"]]);
  });
  it("covers thirteen months without a gap", () => {
    const w = weekWindows("2025-12-01", "2026-12-30");
    expect(w.length).toBe(57);
    expect(w.at(-1)).toEqual(["2026-12-24", "2026-12-30"]);
  });
});
