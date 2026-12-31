import { describe, expect, it } from "vitest";
import { cleanReading, completeness, parseProspectus } from "../../supabase/functions/_shared/prospectus";
import { parseBoard, tidyTitle } from "../../supabase/functions/_shared/prospectus-board";
import { parseCases } from "../../supabase/functions/_shared/prospectus-cases";
import { companyKey, documentFor, documentsFor, isAbout, isExchangeDocument, readableFrom, withoutWrong, type IpoToRead, type OfferDocument } from "../../supabase/functions/_shared/prospectus-documents";

/* Laid-out text as pdftotext prints it. Every company, person, address and number here is invented. */

const BOARD = [
  "       Name                 Designation                      DIN           Address",
  " Asha Ravi Verma      Chairperson and Managing            01234567     12, Lake View Road, Sample Nagar,",
  "                      Director                                         Testpur - 400 001",
  " Kiran Mehta          Whole-Time Director                 02345678     34, Hill Street, Testpur - 400 002",
  " Sunil Rao            Independent Director                03456789     56, Park Lane, Testpur - 400 003",
  " Meera Nair           Independent Director                04567890     78, Garden Row, Testpur - 400 004",
  "",
  "For further details of our Directors, see Our Management on page 200.",
];

describe("parseBoard", () => {
  it("reads names and designations, and leaves out addresses and director numbers", () => {
    const board = parseBoard(BOARD, 0);
    expect(board).toEqual([
      { name: "Asha Ravi Verma", designation: "Chairperson and Managing Director" }, { name: "Kiran Mehta", designation: "Whole-time Director" },
      { name: "Sunil Rao", designation: "Independent Director" }, { name: "Meera Nair", designation: "Independent Director" },
    ]);
    expect(JSON.stringify(board)).not.toMatch(/\d{5}|Road|Lane/);
  });

  it("gives nothing for the second page of a board, which has no one running the company", () => {
    expect(parseBoard([BOARD[0], ...BOARD.slice(4)], 0)).toEqual([]);
    const more = [" Vikram Shah          Independent Director                05678901     90, River Road, Testpur - 400 005"];
    expect(parseBoard([BOARD[0], ...BOARD.slice(4, 6), ...more, ...BOARD.slice(6)], 0)).toEqual([]);
  });

  it("gives nothing when a cell does not fit", () => {
    expect(parseBoard([...BOARD.slice(0, 3), " 34 Hill Street                                       02345678     Testpur", ...BOARD.slice(4)], 0)).toEqual([]);
  });
});

const GRID_HEAD = [
  "  Name of Entity          Criminal       Tax          Statutory or     Disciplinary      Material Civil    Aggregate amount",
  "                          proceedings    proceedings  regulatory       actions by SEBI   litigations       involved",
  "                                                      proceedings      or exchanges                        (₹ in lakhs)",
  "  Company",
];
const GRID = [
  ...GRID_HEAD,
  "  By our Company          Nil            N.A.         N.A.             N.A.              2                 45.50",
  "  Against our Company     1              12*          Nil              N.A.              Nil               1,250.00",
  "  Directors (other than Promoters)",
  "  By our Directors        Nil            N.A.         N.A.             N.A.              Nil               Nil",
  "  Against our Directors   Nil            3            Nil              N.A.              Nil               0.75",
  "  Promoters",
  "  Against our Promoters   Nil            Nil          Nil              Nil               1                 Not ascertainable",
  "  By our Promoters        Nil            N.A.         N.A.             N.A.              Nil               Nil",
];

describe("parseCases", () => {
  it("reads the grid by party and side, with amounts in rupees", () => {
    const cases = parseCases(GRID, 0);
    expect(cases).toHaveLength(6);
    expect(cases[1]).toEqual({ party: "company", side: "against", criminal: 1, tax: 12, regulatory: 0, disciplinary: null, civil: 0, amount: 125_000_000 });
    expect(cases[0]).toMatchObject({ party: "company", side: "by", tax: null, civil: 2, amount: 4_550_000 });
    expect(cases.find((c) => c.party === "promoters" && c.side === "against")).toMatchObject({ civil: 1, amount: null });
  });

  it("drops the whole table when a row does not fill its columns", () => {
    expect(parseCases(GRID.map((l) => (l.includes("Against our Company") ? "  Against our Company     1              12*          Nil" : l)), 0)).toEqual([]);
  });

  it("drops a table whose counts are not whole numbers, or that has no row for the company", () => {
    expect(parseCases(GRID.map((l) => l.replace("12*", "1.2")), 0)).toEqual([]);
    expect(parseCases([...GRID_HEAD.slice(0, 3), ...GRID.slice(6)], 0)).toEqual([]);
  });

  it("reads one long list that names the kind, the side and the party on each line", () => {
    const cases = parseCases([
      "   Nature of Cases                                        Number of cases      Amount involved (₹ in lakhs)",
      "   Litigation involving our Company",
      "   Criminal proceedings against our Company                     Nil                   Nil",
      "   Criminal proceedings by our Company                          1                     5.00",
      "   Civil litigation against our Company                         2                     Not ascertainable",
      "   Direct and indirect tax proceedings                          4                     29.28",
      "   Litigation involving our Promoters",
      "   Criminal proceedings against our Promoters                   Nil                   Nil",
      "   Direct and indirect tax proceedings                          1                     0.07",
    ], 0);
    expect(cases.find((c) => c.party === "company" && c.side === "against")).toMatchObject({ criminal: 0, civil: 2, tax: 4, amount: 2_928_000 });
    expect(cases.find((c) => c.party === "company" && c.side === "by")).toMatchObject({ criminal: 1, amount: 500_000 });
    expect(cases.find((c) => c.party === "promoters")).toMatchObject({ criminal: 0, tax: 1, amount: 7_000 });
  });
});

describe("parseProspectus", () => {
  const cover = ["SAMPLE WIDGETS LIMITED", "Corporate Identity Number: U12345MH2010PLC123456", ...Array<string>(170).fill("")];

  it("finds the registration number on the cover and the auditor under its heading", () => {
    const facts = parseProspectus([...cover, "Statutory Auditors to our Company", "", "M/s Sample Mehta & Co., Chartered Accountants", "12, Lake View Road"].join("\n"));
    expect(facts).toMatchObject({ cin: "U12345MH2010PLC123456", auditors: ["Sample Mehta & Co."], directors: [], cases: [] });
    expect(completeness(facts)).toBe(2);
  });

  it("takes the auditor from the definitions when no heading gives it", () => {
    const facts = parseProspectus([...cover, "Statutory Auditors             The statutory auditors of our Company, being M/s. Sample Rao &", "                               Associates LLP, Chartered Accountants."].join("\n"));
    expect(facts.auditors).toEqual(["Sample Rao & Associates LLP"]);
  });
});

describe("cleanReading", () => {
  const reading = {
    slug: "sample-widgets", document: { kind: "rhp", url: "https://nsearchives.nseindia.com/corporate/sample.pdf", date: "2026-12-01" },
    cin: "U12345MH2010PLC123456", auditors: ["Sample Mehta & Co"], directors: [{ name: "Asha Verma", designation: "Managing Director", din: "01234567", address: "12, Lake View Road" }],
    cases: [{ party: "company", side: "against", criminal: 1, tax: -2, regulatory: "3", disciplinary: null, civil: 0, amount: 100 }],
  };

  it("keeps only the known fields, and only sane values in them", () => {
    const clean = cleanReading(reading);
    expect(clean?.directors).toEqual([{ name: "Asha Verma", designation: "Managing Director" }]);
    expect(clean?.cases).toEqual([{ party: "company", side: "against", criminal: 1, tax: null, regulatory: null, disciplinary: null, civil: 0, amount: 100 }]);
  });

  it("refuses a document that is not an exchange's own copy, and markup or long numbers in names", () => {
    expect(cleanReading({ ...reading, document: { ...reading.document, url: "https://example.com/a.pdf" } })).toBeNull();
    expect(cleanReading({ ...reading, document: { ...reading.document, url: "http://www.bseindia.com/a.pdf" } })).toBeNull();
    expect(cleanReading({ ...reading, slug: "../x" })).toBeNull();
    expect(cleanReading(null)).toBeNull();
  });
  it("takes a money table whole or not at all", () => {
    const uses = [{ label: "Working capital", amount: 1_100_000_000 }, { label: "General corporate purposes", amount: 212_500_000.4 }];
    const money = (over: unknown) => cleanReading({ ...reading, money: over })?.money;
    expect(money({ uses, expenses: [] })).toEqual({ uses: [uses[0], { ...uses[1], amount: 212_500_000 }], expenses: [] });
    expect(money({ uses: [...uses, { label: "<b>x</b>", amount: 5 }] })).toEqual({ uses: [], expenses: [] });
    expect(money({ uses: [...uses, { label: "A plant", amount: 9e15 }] })).toEqual({ uses: [], expenses: [] });
    expect(money(undefined)).toEqual({ uses: [], expenses: [] });
  });
  it("refuses names that carry markup or numbers", () => {
    expect(cleanReading({ ...reading, cin: "abc", directors: [{ name: "<b>Asha</b>", designation: "Director" }, { name: "Asha 01234567", designation: "Director" }] })).toMatchObject({ cin: null, directors: [] });
  });
});

describe("documentFor", () => {
  const ipo: IpoToRead = { slug: "sample-widgets", name: "Sample Widgets India Ltd.", open_date: "2026-12-10", documents: null, read_url: null };
  const offer = (over: Partial<OfferDocument>): OfferDocument => ({ company: "Sample Widgets India Limited", ...over });
  const url = (name: string) => `https://nsearchives.nseindia.com/corporate/${name}.pdf`;

  it("prefers the final prospectus, then the red herring, then the draft", () => {
    const all = offer({ fpAttach: url("fp"), fpDate: "14-Dec-2026", rhpAttach: url("rhp"), rhpDate: "04-Dec-2026", drhpAttach: url("drhp"), drhpDate: "01-Mar-2026" });
    expect(documentFor(ipo, [all])).toEqual({ kind: "prospectus", url: url("fp"), date: "2026-12-14" });
    expect(documentFor(ipo, [{ ...all, fpAttach: "" }])?.kind).toBe("rhp");
    expect(documentFor(ipo, [{ ...all, fpAttach: "", rhpAttach: null }])?.kind).toBe("drhp");
  });

  it("passes over an earlier attempt, another company and other sites", () => {
    expect(documentFor(ipo, [offer({ rhpAttach: url("old"), rhpDate: "04-Dec-2021" })])).toBeNull();
    expect(documentFor(ipo, [offer({ company: "Sample Gadgets Limited", rhpAttach: url("x"), rhpDate: "04-Dec-2026" })])).toBeNull();
    expect(documentFor(ipo, [offer({ rhpAttach: "https://example.com/rhp.pdf", rhpDate: "04-Dec-2026" })])).toBeNull();
    expect(documentFor({ ...ipo, documents: [{ kind: "rhp", url: "https://www.bseindia.com/downloads/ipo/a.pdf" }] }, [])).toMatchObject({ kind: "rhp", date: null });
  });

  it("matches names written differently, and only secure exchange addresses", () => {
    expect(companyKey("Sample Widgets (India) Ltd.")).toBe(companyKey("Sample Widgets Limited"));
    expect(isExchangeDocument("https://www.bseindia.com.evil.example/a.pdf")).toBe(false);
  });
});

describe("the issue page's own link", () => {
  const held = "https://nsearchives.nseindia.com/content/ipo/RHP_SAMPLE.zip";
  const ipo: IpoToRead = { slug: "sample-widgets", name: "Sample Widgets", open_date: "2026-12-10", read_url: null, documents: [{ kind: "rhp", url: held }] };
  it("is read before a draft when NSE's list leaves the later document out, and once when the list has it too", () => {
    const draft = { company: "Sample Widgets Limited", drhpAttach: "https://nsearchives.nseindia.com/draft.zip", drhpDate: "04-Sep-2026" };
    expect(documentsFor(ipo, [draft]).map((d) => d.kind)).toEqual(["rhp", "drhp"]);
    expect(documentsFor(ipo, [{ company: "Sample Widgets Limited", rhpAttach: held, rhpDate: "04-Dec-2026" }]).map((d) => d.url)).toEqual([held]);
  });
});

describe("readableFrom", () => {
  it("reads a small company's document from BSE's main site, which holds the same file", () => {
    expect(readableFrom("https://www.bsesme.com/download/327529/SME_IPO%20Open/a.pdf")).toBe("https://www.bseindia.com/corporates/download/327529/SME_IPO%20Open/a.pdf");
  });
  it("leaves every other address alone", () => {
    for (const url of ["https://www.bseindia.com/downloads/ipo/a.pdf", "https://nsearchives.nseindia.com/content/ipo/a.zip"]) expect(readableFrom(url)).toBe(url);
  });
});

describe("a document filed under the wrong company", () => {
  const cover = (name: string): string => ["RED HERRING PROSPECTUS", `          ${name}`, "Corporate Identity Number: U12345MH2010PLC123456", ...Array(200).fill(""), "Sample Widgets is a rival"].join("\n");
  it("is told by the name on its cover", () => {
    expect(isAbout(cover("SAMPLE WIDGETS INDIA LIMITED"), "Sample Widgets")).toBe(true);
    expect(isAbout(cover("SAMPLE WIDG ETS LIMITED"), "Sample Widgets India Ltd.")).toBe(true);
    expect(isAbout(cover("PAN AB SOLUTION LIMITED"), "Pan AB Solutions")).toBe(true);
    expect(isAbout(cover("MODEL GEARS LIMITED"), "Sample Widgets")).toBe(false);
  });
  it("is not called wrong when the cover is a scan", () => {
    expect(isAbout("", "Sample Widgets")).toBeNull();
    expect(isAbout("3OHDVHUHDG6HFWLRQ", "Sample Widgets")).toBeNull();
  });
  it("leaves the next one to try", () => {
    const url = (name: string) => `https://nsearchives.nseindia.com/corporate/${name}.pdf`;
    const ipo: IpoToRead = { slug: "sample-widgets", name: "Sample Widgets", open_date: "2026-12-10", documents: [{ kind: "rhp", url: "https://www.bseindia.com/downloads/ipo/a.zip" }], read_url: null };
    expect(documentsFor(ipo, [{ company: "Sample Widgets Limited", fpAttach: url("fp"), fpDate: "14-Dec-2026", rhpAttach: url("rhp"), rhpDate: "04-Dec-2026" }]).map((d) => d.url)).toEqual([url("fp"), url("rhp"), "https://www.bseindia.com/downloads/ipo/a.zip"]);
  });
  it("is neither linked nor quoted on the page", () => {
    const documents = [{ kind: "rhp", url: "https://x/a.zip" }, { kind: "company", url: "https://sample.example/" }];
    expect(withoutWrong(documents, { document_url: "https://x/a.zip", wrong_urls: ["https://x/a.zip"], cin: "U1" })).toEqual({ documents: [documents[1]], company_facts: null });
    expect(withoutWrong(documents, { document_url: "https://x/b.pdf", wrong_urls: ["https://x/a.zip"], cin: "U1" })).toEqual({ documents: [documents[1]], company_facts: { document_url: "https://x/b.pdf", cin: "U1" } });
    expect(withoutWrong(documents, null)).toEqual({ documents, company_facts: null });
  });
  it("is posted with the reading, exchange addresses only", () => {
    const posted = { slug: "sample-widgets", document: { kind: "rhp", url: "https://www.bseindia.com/b.pdf", date: null }, tried: "https://www.bseindia.com/a.zip", wrong: ["https://www.bseindia.com/a.zip", "https://evil.example/x", 5] };
    expect(cleanReading(posted)).toMatchObject({ tried: "https://www.bseindia.com/a.zip", wrong: ["https://www.bseindia.com/a.zip"] });
    expect(cleanReading({ ...posted, tried: undefined, wrong: undefined })).toMatchObject({ tried: "https://www.bseindia.com/b.pdf", wrong: [] });
  });
});

describe("tidyTitle", () => {
  it.each([
    ["Whole Time Director", "Whole-time Director"],
    ["whole – time director", "Whole-time Director"],
    ["Chairman & Managing Director", "Chairman and Managing Director"],
    ["Chairman Managing Director", "Chairman and Managing Director"],
    ["Non-executive, Independent Director", "Non-Executive Independent Director"],
    ["Non – Executive Director", "Non-Executive Director"],
    ["Managing Director and CEO", "Managing Director and Chief Executive Officer"],
    ["Independent", "Independent Director"],
    ["Joint Managing Director", "Joint Managing Director"],
    ["Whole-time-Director and Chief-Executive Officer", "Whole-time Director and Chief Executive Officer"],
    ["Manging Director", "Managing Director"],
  ])("writes %s as %s", (printed, tidy) => {
    expect(tidyTitle(printed)).toBe(tidy);
  });
});
