import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decodeFact, factGroups, readFacts } from "../../supabase/functions/_shared/xbrl-facts";
import { parseSegments } from "../../supabase/functions/_shared/filing-segments";
import { parseGovernance } from "../../supabase/functions/_shared/filing-governance";
import { parseRelatedParties } from "../../supabase/functions/_shared/filing-related-parties";
import { parseSustainability } from "../../supabase/functions/_shared/filing-sustainability";
import { parseFilingPage, parseSustainabilityList } from "../../supabase/functions/_shared/filing-registry";
import { parseVotes } from "../../supabase/functions/_shared/filing-votes";

/*
 * Facts from companies' own exchange filings (NSE Integrated Filing, September
 * 2026 quarter; sustainability reports for FY26). The fixtures are real filings
 * cut to the fields read here, without PAN or birth dates.
 */

const filing = (name: string) => readFileSync(`src/test/fixtures/filings/${name}.xml`, "utf-8");
const old = (name: string) => readFileSync(`src/test/fixtures/xbrl/${name}.xml`, "utf-8");

describe("readFacts", () => {
  it("reads name, context, unit and text whatever the attribute order", () => {
    const xml = `<in-capmkt:A unitRef="pure" contextRef="D_X1">1</in-capmkt:A><in-capmkt:B contextRef="I_X1">R &amp;amp; D</in-capmkt:B>`;
    const facts = readFacts(xml, () => true);
    expect(facts).toEqual([
      { name: "A", context: "D_X1", unit: "pure", value: "1" },
      { name: "B", context: "I_X1", unit: null, value: "R & D" },
    ]);
    expect([...factGroups(facts).get("X1")!.keys()]).toEqual(["A", "B"]);
  });

  it("drops markup and placeholders from text", () => {
    expect(decodeFact("&lt;p&gt;Hello&lt;/p&gt;  world")).toBe("Hello world");
    expect(decodeFact("******")).toBe("");
  });
});

describe("tax numbers in filed text", () => {
  it("removes a PAN or a GST number wherever a filer typed one, and keeps other codes", () => {
    expect([decodeFact("AAACX0000X"), decodeFact("Order against GSTIN 24AAACX0000X1Z0 for FY24"), decodeFact("Director (PAN abcpk1234f)")]).toEqual(["", "Order against GSTIN for FY24", "Director (PAN )"]);
    expect([decodeFact("INE002A01018"), decodeFact("AS9100D line")]).toEqual(["INE002A01018", "AS9100D line"]);
  });
});

describe("parseSegments", () => {
  it("reads each segment's quarter and year to date from the current filing format", () => {
    const s = parseSegments(filing("segments-reliance-q2fy27"))!;
    expect(s.quarter.segments.map((x) => x.name)).toEqual(["Oil to Chemicals (O2C)", "Oil and Gas", "Retail", "Digital Services", "Others"]);
    expect(s.quarter.segments[0]).toMatchObject({ revenue: 2_316_010_000_000, result: 223_470_000_000, assets: 5_574_690_000_000, liabilities: 2_630_240_000_000 });
    expect(s.quarter).toMatchObject({ gross: 4_031_410_000_000, inter: 408_730_000_000, net: 3_622_680_000_000 });
    expect(s.ytd!.segments[2]).toMatchObject({ name: "Retail", revenue: 1_821_260_000_000, result: 88_290_000_000 });
  });

  it("reads a bank's segments, including a negative unallocated result", () => {
    const s = parseSegments(filing("segments-hdfcbank-q2fy27"))!;
    expect(s.quarter.segments).toHaveLength(7);
    expect(s.quarter.segments.find((x) => x.name === "Unallocated")).toMatchObject({ revenue: 0, result: -5_717_000_000 });
  });

  it("reads the older format, where the context names the table", () => {
    const s = parseSegments(old("tataelxsi-q3fy23-standalone"))!;
    expect(s.quarter.segments).toEqual([
      { name: "Software development & services", revenue: 7_963_780_000, result: 2_827_078_000, assets: null, liabilities: null },
      { name: "System integration & support services", revenue: 213_651_000, result: 4_097_000, assets: null, liabilities: null },
    ]);
  });

  it("leaves out a business that was sold or demerged and is filed as zeros", () => {
    const seg = (i: number, name: string, v: number) =>
      `<in-capmkt:DescriptionOfReportableSegment contextRef="OneReportable${i}D">${name}</in-capmkt:DescriptionOfReportableSegment><in-capmkt:SegmentRevenue contextRef="OneReportable${i}D">${v}</in-capmkt:SegmentRevenue>`;
    expect(parseSegments(`${seg(1, "Zinc", 100)}${seg(2, "Copper", 50)}${seg(3, "Aluminium", 0)}`)!.quarter.segments.map((s) => s.name)).toEqual(["Zinc", "Copper"]);
  });

  it("returns null for a single-segment company and for figures that do not add up", () => {
    expect(parseSegments(`<in-capmkt:IsCompanyReportingMultisegmentOrSingleSegment contextRef="OneD">Single segment</in-capmkt:IsCompanyReportingMultisegmentOrSingleSegment>`)).toBeNull();
    const seg = (i: number, name: string, v: number) =>
      `<in-capmkt:DescriptionOfReportableSegment contextRef="OneReportable${i}D">${name}</in-capmkt:DescriptionOfReportableSegment><in-capmkt:SegmentRevenue contextRef="OneReportable${i}D">${v}</in-capmkt:SegmentRevenue>`;
    expect(parseSegments(`${seg(1, "A", 100)}${seg(2, "B", 50)}<in-capmkt:SegmentRevenue contextRef="OneD">900</in-capmkt:SegmentRevenue>`)).toBeNull();
    expect(parseSegments(`${seg(1, "A", 100)}${seg(2, "B", 50)}<in-capmkt:SegmentRevenue contextRef="OneD">150</in-capmkt:SegmentRevenue>`)!.quarter.segments).toHaveLength(2);
  });
});

describe("parseGovernance", () => {
  const g = parseGovernance(filing("governance-vimtalabs-q2fy27"))!;

  it("reads the board with roles, tenure and other listed boards", () => {
    expect(g.directors).toHaveLength(8);
    expect(g.directors[0]).toMatchObject({ name: "Sivalinga Prasad Vasireddi", din: "00242288", category: "Executive", roles: ["Chairperson"], appointed: "1990-11-16", listed_boards: 1 });
    expect(g.directors.some((d) => d.roles.includes("Managing Director"))).toBe(true);
    expect(g.directors.filter((d) => d.category === "Independent").length).toBeGreaterThan(0);
  });

  it("reads committees, meetings, complaints and cyber incidents", () => {
    expect(g.committees.map((c) => c.name)).toContain("Audit Committee");
    expect(g.committees.find((c) => c.name === "Audit Committee")!.members[0].chair).toBe(true);
    expect(g.board_meetings[0]).toMatchObject({ date: "2026-07-20" });
    expect(g.complaints).toEqual({ opening: 0, received: 1, resolved: 1, pending: 0 });
    expect(g.cyber_incidents).toBe(1);
  });

  it("names the committees filed as \"Other Committee\", once per member, without those who left", () => {
    const row = (n: number, other: string, member: string, left = "") => `<in-capmkt:NameOfCommittee contextRef="D_CompComit${n}">Other Committee</in-capmkt:NameOfCommittee><in-capmkt:NameOfOtherCommittee contextRef="D_CompComit${n}">${other}</in-capmkt:NameOfOtherCommittee><in-capmkt:NameOfCommitteeMembers contextRef="D_CompComit${n}">${member}</in-capmkt:NameOfCommitteeMembers>${left && `<in-capmkt:DateOfCessationOfDirectorInCommittee contextRef="CompComit${n}">${left}</in-capmkt:DateOfCessationOfDirectorInCommittee>`}`;
    const xml = `<in-capmkt:NameOftheDirector contextRef="D_CompBOD1">A B</in-capmkt:NameOftheDirector>` + row(1, "MANAGEMENT COMMITTEE", "A B") + row(2, "MANAGEMENT COMMITTEE", "A B") + row(3, "SHARE COMMITTEE", "A B") + row(4, "SHARE COMMITTEE", "C D", "2026-08-01");
    expect(parseGovernance(xml)?.committees.map((c) => [c.name, c.members.map((m) => m.name)])).toEqual([["MANAGEMENT COMMITTEE", ["A B"]], ["SHARE COMMITTEE", ["A B"]]]);
  });
  it("works out the open complaints itself, because the filed balance can be negative", () => {
    const n = (name: string, context: string, v: number) => `<in-capmkt:${name} contextRef="${context}">${v}</in-capmkt:${name}>`;
    const xml = `<in-capmkt:NameOftheDirector contextRef="D_CompBOD1">A B</in-capmkt:NameOftheDirector>${n("NoOfInvestorComplaints", "PY_I", 7)}${n("NoOfInvestorComplaintsReceivedDuringThePeriod", "MainD", 18)}${n("NoOfInvestorComplaintsDisposedOffDuringThePeriod", "MainD", 24)}${n("NoOfInvestorComplaintsDuringThePeriod", "MainD", -6)}`;
    expect(parseGovernance(xml)!.complaints).toEqual({ opening: 7, received: 18, resolved: 24, pending: 1 });
  });

  it("reads fines and unlisted companies bought", () => {
    const v = parseGovernance(filing("governance-vedl-q2fy27"))!;
    expect(v.penalties[0]).toMatchObject({ authority: "BSE Limited", date: "2026-08-25" });
    expect(v.acquisitions[0]).toEqual({ company: "Incab Industries Limited", date: "2026-08-05", pct: 100 });
    expect(parseGovernance(filing("governance-reliance-q2fy27"))!.penalties).toHaveLength(3);
  });

  it("never carries a PAN or a birth date, even when the filing has one", () => {
    const xml = `<in-capmkt:NameOftheDirector contextRef="D_CompBOD1">A B</in-capmkt:NameOftheDirector><in-capmkt:PermanentAccountNumberOfDirector contextRef="D_CompBOD1">ABCDE1234F</in-capmkt:PermanentAccountNumberOfDirector><in-capmkt:DateOfBirth contextRef="CompBOD1">1950-01-01</in-capmkt:DateOfBirth>`;
    const text = JSON.stringify(parseGovernance(xml));
    expect(text).not.toContain("ABCDE1234F");
    expect(text).not.toContain("1950-01-01");
  });
});

describe("parseRelatedParties", () => {
  const r = parseRelatedParties(filing("related-parties-vimtalabs-h1fy27"))!;

  it("adds up one party's deals of one kind, largest first", () => {
    expect(r.transactions[0].amount).toBeGreaterThanOrEqual(r.transactions[1].amount);
    expect(r.transactions.find((t) => t.relationship === "Executive Chairman")).toMatchObject({ type: "Remuneration", amount: 11_090_000, entity: null });
  });

  it("totals only the listed company's own side, so nothing is counted twice", () => {
    const row = (i: number, entity: string, party: string, amount: number) =>
      `<in-capmkt:NameOfListedEntityOrSubsidiaryEnteringIntoTheTransaction contextRef="D_RelatedPartyTransaction${i}">${entity}</in-capmkt:NameOfListedEntityOrSubsidiaryEnteringIntoTheTransaction><in-capmkt:NameOfCounterParty contextRef="D_RelatedPartyTransaction${i}">${party}</in-capmkt:NameOfCounterParty><in-capmkt:TypeOfRelatedPartyTransaction contextRef="D_RelatedPartyTransaction${i}">Sale of goods or services</in-capmkt:TypeOfRelatedPartyTransaction><in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod contextRef="D_RelatedPartyTransaction${i}">${amount}</in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod>`;
    const xml = `<in-capmkt:NameOfTheCompany contextRef="OneI">Parent Ltd</in-capmkt:NameOfTheCompany>${row(1, "Parent Limited", "Sub Ltd", 500)}${row(2, "Sub Ltd", "Parent Limited", 500)}`;
    const p = parseRelatedParties(xml)!;
    expect(p.by_type).toEqual([{ type: "Sale of goods or services", amount: 500 }]);
    expect(p.transactions.map((t) => t.entity)).toEqual([null, "Sub Ltd"]);
  });

  it("does not name directors' relatives", () => {
    const xml = `<in-capmkt:NameOfCounterParty contextRef="D_RelatedPartyTransaction1">Jane Roe</in-capmkt:NameOfCounterParty><in-capmkt:RelationshipOfTheCounterpartyWithTheListedEntityOrItsSubsidiary contextRef="D_RelatedPartyTransaction1">Relative of KMP</in-capmkt:RelationshipOfTheCounterpartyWithTheListedEntityOrItsSubsidiary><in-capmkt:TypeOfRelatedPartyTransaction contextRef="D_RelatedPartyTransaction1">Rent</in-capmkt:TypeOfRelatedPartyTransaction><in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod contextRef="D_RelatedPartyTransaction1">100</in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod>`;
    expect(JSON.stringify(parseRelatedParties(xml))).not.toContain("Jane Roe");
  });

  it("shows nothing when the amounts are many times the company itself, as when rupees are typed for lakhs", () => {
    const deal = (amount: number, assets: number | null) => parseRelatedParties([
      assets === null ? "" : `<in-capmkt:Assets contextRef="OneI" unitRef="INR">${assets}</in-capmkt:Assets>`,
      `<in-capmkt:NameOfCounterParty contextRef="D_RelatedPartyTransaction1">Group Co Limited</in-capmkt:NameOfCounterParty>`,
      `<in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod contextRef="D_RelatedPartyTransaction1" unitRef="INR">${amount}</in-capmkt:AmountOfRelatedPartyTransactionDuringTheReportingPeriod>`,
    ].join(""));
    expect(deal(52_200_000_000_000, 28_500_000_000)).toBeNull();
    expect(deal(16_600_000_000, 2_930_000_000)?.transactions).toHaveLength(1);
    expect(deal(52_200_000_000_000, null)).toBeNull();
    expect(deal(1_000_000, null)?.count).toBe(1);
  });
  it("returns null when the filing has none", () => {
    expect(parseRelatedParties(filing("segments-reliance-q2fy27"))).toBeNull();
  });
});

describe("parseSustainability", () => {
  it("puts every company on the same units", () => {
    const tcs = parseSustainability(filing("brsr-tcs-fy26"))!;
    const vimta = parseSustainability(filing("brsr-vimtalabs-fy26"))!;
    expect(tcs.current.energy_gj).toBeCloseTo(1_884_760.27, 1);
    expect(vimta.current.energy_gj).toBeCloseTo(44_714.4, 1);
    expect(tcs.current).toMatchObject({ scope1_t: 22_631, scope2_t: 53_971, scope3_t: 573_872, water_kl: 2_832_920, waste_t: 8_808.4 });
    expect(tcs.previous.scope1_t).toBe(20_494.8);
    expect(tcs.current.renewable_pct).toBeCloseTo(79.04, 1);
  });

  it("reads the people, reach and products", () => {
    const s = parseSustainability(filing("brsr-tcs-fy26"))!;
    expect(s.people).toMatchObject({ employees: 617_437, employees_women: 217_878, permanent: 584_519, workers: 0 });
    expect(s.current.attrition_pct).toBeCloseTo(13.7, 5);
    expect(s.current.worker_attrition_pct).toBeNull();
    expect(s.reach).toMatchObject({ countries: 55, states: 36, exports_pct: 94.1, offices_india: 126, offices_abroad: 185 });
    expect(s.current.board_women_pct).toBe(25);
    expect(parseSustainability(filing("brsr-vimtalabs-fy26"))!.products).toEqual([{ name: "Contract research & testing services", pct: 100 }]);
  });

  it("leaves out a figure whose unit it does not know", () => {
    const xml = `<in-capmkt:NumberOfCountriesWhereMarketServedByTheEntity contextRef="DCYMain">3</in-capmkt:NumberOfCountriesWhereMarketServedByTheEntity><in-capmkt:TotalWasteGenerated contextRef="DCYMain" unitRef="Barrels">12</in-capmkt:TotalWasteGenerated>`;
    expect(parseSustainability(xml)!.current.waste_t).toBeNull();
  });
});

describe("parseSustainability: the business itself", () => {
  const dixon = parseSustainability(filing("brsr-dixon-fy26"))!;

  it("reads what the company does, by share of turnover", () => {
    expect(dixon.business!.activities.slice(0, 2)).toEqual([
      { name: "Consumer Electronics", detail: "Manufacturing & Design", pct: 54 },
      { name: "Home Appliances & Engineering", detail: "Manufacturing & Design", pct: 36 },
    ]);
  });

  it("keeps the customers paragraph by paragraph, so a list of clients stays a list", () => {
    const lines = dixon.business!.customers!.split("\n");
    expect(lines).toContain("Consumer Electronics: Clients include Xiaomi, Samsung, Hisense, Panasonic, Acer, Toshiba, BPL, Lloyd, VU");
    expect(lines.every((l) => l === l.trim() && l !== "")).toBe(true);
  });

  it("reads who it buys from and sells to, this year and last", () => {
    expect(dixon.business!.buying).toMatchObject({ small_producers_pct: [10, 12], india_pct: [49, 52], group_pct: [3.9, 6.04], payable_days: [61, 57] });
    expect(dixon.business!.selling).toMatchObject({ group_pct: [3.08, 4.74] });
  });

  it("treats a pair of zeros as a skipped question", () => {
    expect(dixon.business!.buying.traders_pct).toBeNull();
    expect(dixon.business!.selling.dealers_pct).toBeNull();
  });

  it("lists the companies it holds, with the stake", () => {
    const held = dixon.business!.holdings;
    expect(held).toHaveLength(16);
    expect(held[2]).toEqual({ name: "Dixon Electro Appliances Private Limited", role: "subsidiary", pct: 51 });
    // A stake filed as 0 is unknown, not nothing.
    expect(held.at(-1)!.pct).toBeNull();
    expect(held.filter((h) => h.role === "joint_venture")).toHaveLength(3);
  });

  it("copes with a report that names companies without saying what they are", () => {
    const xml = `<in-capmkt:NumberOfStatesWhereMarketServedByTheEntity contextRef="DCYMain">3</in-capmkt:NumberOfStatesWhereMarketServedByTheEntity><in-capmkt:NameOfTheHoldingOrSubsidiaryAssociateCompaniesOrJointVentures contextRef="D_HoldingSubsidiaryAssociateCompaniesAndJointVentures1">Acme Limited</in-capmkt:NameOfTheHoldingOrSubsidiaryAssociateCompaniesOrJointVentures>`;
    expect(parseSustainability(xml)!.business!.holdings).toEqual([{ name: "Acme Limited", role: null, pct: null }]);
  });
});

describe("parseVotes", () => {
  const TODAY = "2026-12-24";
  const meeting = (date: string, agendas: unknown[], broadcast = "10-Jun-2026 10:00:00") =>
    ({ metadata: { vrSymbol: "ABC", vrTimestamp: date, vrMeetingType: "AGM", vrbroadcastDt: broadcast, vrAttachment: "https://nsearchives.nseindia.in/corporate/x.pdf", agendas } });
  const item = (text: string, yes: string | null, no: string | null) => ({ vrResolution: text, vrResReq: "Ordinary", vrTotPercFor: yes, vrTotPercAgainst: no });

  it("drops the unreadable marks NSE leaves where curly quotes were", () => {
    const [vote] = parseVotes([meeting("09-JUN-2026", [item("To approve \uFFFD\uFFFD\uFFFDX Limited \uFFFD\uFFFD\uFFFD Stock Option Scheme 2026\uFFFD\uFFFD\uFFFD and its trust", "98", "2")])], TODAY);
    expect(vote.resolutions[0].text).toBe("To approve X Limited Stock Option Scheme 2026 and its trust");
  });

  it("reads each resolution's result, newest meeting first, without director numbers", () => {
    const votes = parseVotes([
      meeting("19-JUN-2025", [item("To adopt accounts", "99.83", "0.17")]),
      meeting("09-JUN-2026", [item("To appoint a Director in place of A Person (DIN 00121863)", "96.49", "3.51")]),
    ], TODAY);
    expect(votes.map((v) => v.date)).toEqual(["2026-06-09", "2025-06-19"]);
    expect(votes[0].resolutions[0]).toEqual({ text: "To appoint a Director in place of A Person", kind: "Ordinary", for_pct: 96.49, against_pct: 3.51 });
  });

  it("joins one meeting filed in parts, and a correction replaces the first figure", () => {
    const votes = parseVotes([
      meeting("09-JUN-2026", [item("To adopt accounts", "99", "1")], "11-Jun-2026 10:00:00"),
      meeting("09-JUN-2026", [item("To adopt accounts", "90", "10"), item("To pay a dividend", "100", "0")], "10-Jun-2026 10:00:00"),
    ], TODAY);
    expect(votes).toHaveLength(1);
    expect(votes[0].resolutions).toMatchObject([{ text: "To adopt accounts", for_pct: 99 }, { text: "To pay a dividend", for_pct: 100 }]);
  });

  it("skips rows without a usable result, and meetings dated in the future", () => {
    expect(parseVotes([meeting("09-JUN-2026", [item("X", null, null)])], TODAY)).toEqual([]);
    expect(parseVotes([meeting("23-JUL-2027", [item("X", "100", "0")])], TODAY)).toEqual([]);
    expect(parseVotes({ error: "x" }, TODAY)).toEqual([]);
  });
});

describe("the filing lists", () => {
  const row = { symbol: "TCS", type: "Integrated Filing- Financials", qe_Date: "30-SEP-2026", consolidated: "Consolidated", broadcast_Date: "10-Oct-2026 17:35:09", xbrl: "https://nsearchives.nseindia.in/corporate/xbrl/A_WEB.xml" };

  it("reads financial and governance filings, dating a revision by its revision", () => {
    const page = parseFilingPage({ totalCount: 7780, data: [row, { ...row, type: "Integrated Filing- Governance", consolidated: null, broadcast_Date: null, revised_Date: "23-DEC-2026 13:56:12" }] });
    expect(page).toMatchObject({ rows: 2, total: 7780 });
    expect(page.filings[0]).toMatchObject({ kind: "financials", basis: "consolidated", period_end: "2026-09-30", filed_at: "2026-10-10T12:05:09.000Z" });
    expect(page.filings[1]).toMatchObject({ kind: "governance", basis: null, filed_at: "2026-12-23T08:26:12.000Z" });
  });

  it("drops rows without a document on NSE's archive", () => {
    for (const xbrl of ["https://nsearchives.nseindia.in/corporate/xbrl/-", "https://evil.example/a.xml", null]) {
      expect(parseFilingPage({ data: [{ ...row, xbrl }] }).filings).toEqual([]);
    }
  });

  it("reads the sustainability list", () => {
    expect(parseSustainabilityList({ data: [{ symbol: "NAVNETEDUL", fyFrom: 2025, fyTo: 2026, submissionDate: "05-Dec-2026", revisionDate: "-", xbrlFile: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_1.xml" }] }))
      .toEqual([{ xbrl_url: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_1.xml", symbol: "NAVNETEDUL", kind: "sustainability", basis: null, period_end: "2026-03-31", filed_at: "2026-12-04T18:30:00.000Z" }]);
  });
});
