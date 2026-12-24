import { describe, expect, it } from "vitest";
import { cinFacts, parentOf, parseMca, pickLei, validCin } from "../../supabase/functions/_shared/unlisted-registers";
import { bseDebtStories, filingTitle, nseDebtStories } from "../../supabase/functions/_shared/unlisted-exchange-filings";

const CIN = "U74899DL1991PLC046774";
const LEI = "335800TESTTESTTEST01";
const entry = (over: Record<string, unknown> = {}, links: Record<string, unknown> = {}) => ({
  id: LEI,
  attributes: {
    entity: {
      legalName: { name: "EXAMPLE FINCORP LIMITED" }, registeredAs: CIN, category: "GENERAL", status: "ACTIVE", creationDate: "1991-12-15T18:30:00Z",
      legalAddress: { country: "IN", addressLines: ["34 COMMUNITY CENTRE", " BASANT LOK "], city: "NEW DELHI", postalCode: "110057" }, ...over,
    },
  },
  relationships: links,
});
const want = { cin: CIN, slug: "example-fincorp", names: ["Example Fincorp"] };

describe("company identification numbers", () => {
  it("reads state, year and kind", () => {
    expect(cinFacts(CIN)).toEqual({ state: "Delhi", year: 1991, kind: "Public limited company" });
    expect(cinFacts(` ${CIN.toLowerCase()} `)?.year).toBe(1991);
  });
  it("refuses anything that is not a CIN, a GST number included", () => {
    expect([validCin("07AAACH0157J1ZZ"), validCin(""), validCin(null), cinFacts("U74899")]).toEqual([null, null, null, null]);
  });
  it("leaves an unknown state or kind out rather than guess", () => {
    expect(cinFacts("U74899ZZ1991XYZ046774")).toEqual({ state: null, year: 1991, kind: null });
  });
});

describe("LEI entries", () => {
  it("takes the entry with the same CIN and reads its day in Indian time", () => {
    const match = pickLei({ data: [entry()] }, want);
    expect(match?.record).toMatchObject({ lei: LEI, cin: CIN, registered: "1991-12-16", address: "34 COMMUNITY CENTRE, BASANT LOK, NEW DELHI, 110057" });
  });
  it("refuses another company, a fund of the same name and a foreign one", () => {
    expect(pickLei({ data: [entry({ registeredAs: "U74899DL1991PLC000001" })] }, want)).toBeNull();
    expect(pickLei({ data: [entry({ category: "FUND" })] }, want)).toBeNull();
    expect(pickLei({ data: [entry({ legalAddress: { country: "SG" } })] }, want)).toBeNull();
  });
  it("needs the exact name when we hold no CIN", () => {
    expect(pickLei({ data: [entry()] }, { ...want, cin: null })?.record.lei).toBe(LEI);
    expect(pickLei({ data: [entry({ legalName: { name: "EXAMPLE FINCORP EMPLOYEES PROVIDENT FUND" } })] }, { ...want, cin: null })).toBeNull();
  });
  it("follows only the index's own links to a parent", () => {
    const at = (url: string) => ({ "direct-parent": { links: { "lei-record": url } } });
    expect(pickLei({ data: [entry({}, at("https://api.gleif.org/api/v1/lei-records/X"))] }, want)?.links.direct).toBe("https://api.gleif.org/api/v1/lei-records/X");
    expect(pickLei({ data: [entry({}, at("https://example.com/lei-records/X"))] }, want)?.links.direct).toBeNull();
  });
  it("reads a parent's name and survives a malformed answer", () => {
    expect(parentOf({ data: entry() })).toEqual({ name: "EXAMPLE FINCORP LIMITED", country: "IN" });
    expect([parentOf(null), pickLei("<html>", want), pickLei({ data: [null] }, want)]).toEqual([null, null, null]);
  });
});

describe("company master data", () => {
  const row = { CIN, CompanyName: "EXAMPLE FINCORP LIMITED", CompanyStatus: "Active", AuthorizedCapital: "2500000000.00", PaidupCapital: 1273000000, CompanyRegistrationdate_date: "1991-12-16", CompanyClass: "Public", Registered_Office_Address: "NA" };
  it("reads capital, status and date", () => {
    expect(parseMca({ records: [row] }, CIN)).toMatchObject({ status: "Active", authorised_capital: 2_500_000_000, paid_up_capital: 1_273_000_000, registered: "1991-12-16", address: null });
  });
  it("refuses an answer about another company", () => {
    expect(parseMca({ records: [{ ...row, CIN: "U74899DL1991PLC000001" }] }, CIN)).toBeNull();
    expect(parseMca({ error: "key" }, CIN)).toBeNull();
  });
});

describe("a company's own exchange filings", () => {
  const nse = (over: Record<string, unknown> = {}) => ({
    sm_name: "Example Fincorp Limited", desc: "Change in Directors", attchmntText: "Example Fincorp Limited has informed the Exchange regarding Appointment of Mr A B as Director [DIN: 01234567]",
    attchmntFile: "https://nsearchives.nseindia.com/corporate/x.pdf", an_dt: "23-Dec-2026 18:10:00", ...over,
  });
  const slugs = new Map([["example-fincorp", "example-fincorp"]]);

  it("keeps a filing by the company, without the covering phrase or the director's number", () => {
    const [s] = nseDebtStories([nse()], slugs);
    expect(s).toMatchObject({ match_key: "example-fincorp", topic: "people", kind: "filing", source: "Company filing with NSE", title: "Appointment of Mr A B as Director" });
    expect(s.title_key.endsWith("2026-12-23")).toBe(true);
  });
  it("drops routine notices, other companies and files hosted elsewhere", () => {
    expect(nseDebtStories([
      nse({ desc: "Record Date", attchmntText: "Record date for payment of interest" }),
      nse({ desc: "Intimation", attchmntText: "Intimation as per Regulation 50(2) of the SEBI(LODR) Regulations, 2015" }),
      nse({ sm_name: "Another Finance Limited" }),
      nse({ attchmntFile: "https://example.com/x.pdf" }),
    ], slugs)).toEqual([]);
  });
  it("shows one results story a day", () => {
    const results = nse({ desc: "Financial Results", attchmntText: "Financial results for the quarter ended September 30, 2026" });
    expect(nseDebtStories([results, nse({ ...results, desc: "Outcome of Board Meeting", attchmntText: "Unaudited financial results for the quarter ended September 30, 2026" })], slugs)).toHaveLength(1);
  });
  it("reads BSE's page only for the company asked about", () => {
    const row = { SLONGNAME: "Example Fincorp Ltd", NEWSSUB: "Example Fincorp Ltd - 975123 - Scheme of amalgamation approved by NCLT", HEADLINE: "", ATTACHMENTNAME: "a1-b2.pdf", NEWS_DT: "2026-12-20T17:01:02.5" };
    const [s] = bseDebtStories({ Table: [row] }, "example-fincorp");
    expect(s).toMatchObject({ topic: "legal", title: "Scheme of amalgamation approved by NCLT", url: "https://www.bseindia.com/xml-data/corpfiling/AttachLive/a1-b2.pdf" });
    expect(bseDebtStories({ Table: [row, { ...row, ATTACHMENTNAME: "../x.pdf" }] }, "someone-else")).toEqual([]);
  });
  it("cuts a very long title at a word", () => {
    const title = filingTitle(`Board approves ${"the scheme of arrangement ".repeat(20)}`);
    expect(title.length).toBeLessThanOrEqual(221);
    expect(title.endsWith("…")).toBe(true);
  });
});
