import { describe, expect, it } from "vitest";
import { currentStakes, parseStake, stakeFilings, stakesDue, type Stake } from "../../supabase/functions/_shared/sec-stakes";

const FORM = { accession: "0001-26-000001", form: "SCHEDULE 13G", date: "2026-04-29" };
const person = (name: string, percent: string, shares = "1,000") => `<coverPageHeaderReportingPersonDetails><reportingPersonName>${name}</reportingPersonName><reportingPersonBeneficiallyOwnedAggregateNumberOfShares>${shares}</reportingPersonBeneficiallyOwnedAggregateNumberOfShares><classPercent>${percent}</classPercent></coverPageHeaderReportingPersonDetails>`;
const passive = (people: string, cik = "0000320193") => `<edgarSubmission><eventDateRequiresFilingThisStatement>03/31/2026</eventDateRequiresFilingThisStatement><issuerCik>${cik}</issuerCik>${people}</edgarSubmission>`;
const stake = (holder: string, percent: number, filed: string, shares: number | null = null): Stake => ({ accession: `${holder}${filed}`, cik: 1, holder, others: 0, percent, shares, as_of: null, filed, active: false, url: "", people: [holder] });

describe("a form on a holding above 5%", () => {
  it("reads the largest of those who report the same shares", () => {
    expect(parseStake(passive(person("Fund &amp; Co", "7.1") + person("Its Manager", "7.48", "1099168953")), 320193, FORM)).toEqual({
      accession: "0001-26-000001", cik: 320193, holder: "Its Manager", others: 1, percent: 7.48, shares: 1099168953, as_of: "2026-03-31", filed: "2026-04-29", active: false, url: "https://www.sec.gov/Archives/edgar/data/320193/000126000001/0001-26-000001-index.htm", people: ["Fund & Co", "Its Manager"],
    });
  });

  it("reads an ampersand written twice over only once", () => {
    expect(parseStake(passive(person("A &amp;lt;B&amp;gt; Fund", "7")), 320193, FORM)?.holder).toBe("A &lt;B&gt; Fund");
  });

  it("reads a 13D, which names its fields otherwise, with a prefix or without", () => {
    const xml = "<s:edgarSubmission><s:dateOfEvent>06/16/2026</s:dateOfEvent><s:issuerCIK>0000320193</s:issuerCIK><s:reportingPersonInfo><s:reportingPersonName>A Founder</s:reportingPersonName><s:aggregateAmountOwned>50.00</s:aggregateAmountOwned><s:percentOfClass>19.9</s:percentOfClass></s:reportingPersonInfo></s:edgarSubmission>";
    expect(parseStake(xml, 320193, { ...FORM, form: "SCHEDULE 13D/A" })).toMatchObject({ holder: "A Founder", percent: 19.9, shares: 50, as_of: "2026-06-16", active: true });
  });

  it("refuses the company's own form on another company, and one without a usable share", () => {
    expect(parseStake(passive(person("Apple Inc", "9"), "0000000099"), 320193, FORM)).toBeNull();
    expect(parseStake(passive(person("X", "748")), 320193, FORM)).toBeNull();
    expect(parseStake(passive(""), 320193, FORM)).toBeNull();
  });

  it("lists the forms of the past two years only", () => {
    const recent = { form: ["SCHEDULE 13G/A", "4", "SC 13G", "SCHEDULE 13D"], accessionNumber: ["a", "b", "c", "d"], filingDate: ["2026-02-01", "2026-02-01", "2026-02-01", "2024-12-20"] };
    expect(stakeFilings({ filings: { recent } }, new Date("2026-12-30")).map((f) => f.accession)).toEqual(["a"]);
    expect(stakeFilings(null, new Date())).toEqual([]);
  });

  it("passes over forms the company filed itself, which are about others", () => {
    const recent = { form: ["SCHEDULE 13G", "SCHEDULE 13G"], accessionNumber: ["0000019617-26-000009", "0002012383-26-000001"], filingDate: ["2026-02-01", "2026-02-01"] };
    expect(stakeFilings({ cik: "0000019617", filings: { recent } }, new Date("2026-12-30")).map((f) => f.accession)).toEqual(["0002012383-26-000001"]);
  });
});

describe("the holders now", () => {
  it("keeps each one's newest form, largest first, and drops one who fell below 5%", () => {
    const list = [stake("The Vanguard Group", 9.4, "2025-07-01"), stake("Vanguard Group, Inc.", 0, "2026-04-01"), stake("Vanguard Capital Management", 7.4, "2026-04-29"), stake("BlackRock, Inc.", 8, "2025-01-01"), stake("BlackRock Inc", 7.2, "2026-01-01")];
    expect(currentStakes(list).map((s) => [s.holder, s.percent])).toEqual([["Vanguard Capital Management", 7.4], ["BlackRock Inc", 7.2]]);
  });

  it("drops a manager whose last form names one of its funds first", () => {
    const before = { ...stake("Its Manager", 7.48, "2025-04-01", 900), people: ["A Fund", "Its Manager"] }, exit = { ...stake("A Fund", 0, "2026-04-01", 0), people: ["A Fund", "Its Manager"] };
    expect(currentStakes([before, exit])).toEqual([]);
  });

  it("shows shares that passed to an estate once", () => {
    expect(currentStakes([stake("W Buffett", 38.4, "2026-11-20", 182140), stake("Estate of W Buffett", 38.4, "2026-12-14", 182140)]).map((s) => s.holder)).toEqual(["Estate of W Buffett"]);
  });

  it("asks only for forms not read, a refused one included, and forgets those off the list", () => {
    const form = (accession: string) => ({ ...FORM, accession }), old = stake("A", 6, "2026-01-01");
    const [due, ...rest] = stakesDue([{ symbol: "X", cik: 1, stake_forms: [form("n"), form("o"), form("other")], stakes_read: { o: old, other: null, gone: old } }, { symbol: "Y", cik: 2, stake_forms: [form("o")], stakes_read: { o: null } }, { symbol: "Z", cik: 3, stake_forms: null, stakes_read: null }]);
    expect(rest).toEqual([]);
    // Every form gone from the list: due once more, so that its holders go too.
    expect(stakesDue([{ symbol: "X", cik: 1, stake_forms: [], stakes_read: { gone: old } }])).toEqual([{ symbol: "X", cik: 1, unread: [], read: {}, stakes: [] }]);
    expect(due).toEqual({ symbol: "X", cik: 1, unread: [form("n")], read: { o: old, other: null }, stakes: [old] });
  });
});
