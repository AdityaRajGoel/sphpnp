import { describe, expect, it } from "vitest";
import { parseProfile, secFolder } from "../../supabase/functions/_shared/world-profile";

const NOW = Date.parse("2026-12-28T00:00:00Z");
const at = (iso: string) => ({ raw: Date.parse(iso) / 1000, fmt: iso });
const trade = (over: object) => ({ startDate: at("2026-12-22"), filerName: "NEWSTEAD JENNIFER", filerRelation: "General Counsel", shares: { raw: 2480 }, value: { raw: 855_699 }, transactionText: "Sale at price 345.04 per share.", ...over });
const answer = (over: object = {}) => ({ quoteSummary: { result: [{
  assetProfile: { industry: "Consumer Electronics", city: "Cupertino", country: "United States", fullTimeEmployees: 167_000, website: "http://www.apple.com/", longBusinessSummary: "Apple Inc. designs…" },
  majorHoldersBreakdown: { insidersPercentHeld: { raw: 0.0169 }, institutionsPercentHeld: 0.6654, institutionsCount: 7814 },
  institutionOwnership: { ownershipList: [{ organization: "Tiny LLC", pctHeld: { raw: 0 } }, { organization: "Blackrock Inc.", pctHeld: { raw: 0.0796 }, reportDate: at("2026-09-30") }] },
  insiderTransactions: { transactions: [trade({}), trade({ transactionText: "Stock Award(Grant) at price 0.00 per share." }), trade({ startDate: at("2024-01-02") }), trade({ value: { raw: 195 } })] },
  secFilings: { filings: [{ date: "2026-11-03", type: "10-K", title: "Periodic Financial Reports", edgarUrl: "https://finance.yahoo.com/sec-filing/AAPL/0000320193-26-000026_320193" }, { date: "2026-11-09", type: "25-NSE", title: "Notification", edgarUrl: "https://finance.yahoo.com/sec-filing/AAPL/0001354457-26-001062_320193" }] },
  ...over,
}] } });

describe("a company's profile", () => {
  it("keeps the facts and never the source's written description", () => {
    const profile = parseProfile(answer(), NOW)!;
    expect(profile).toMatchObject({ industry: "Consumer Electronics", city: "Cupertino", employees: 167_000, website: "https://www.apple.com", insiders: 1.69, institutions: 66.54, institution_count: 7814 });
    expect(JSON.stringify(profile)).not.toContain("designs");
  });
  it("keeps the dividend already set, and a payment day only when it follows it", () => {
    const set = (calendarEvents: object) => parseProfile(answer({ calendarEvents }), NOW)!.dividend;
    expect(set({ exDividendDate: at("2027-01-04"), dividendDate: at("2027-01-20") })).toEqual({ ex: "2027-01-04", paid: "2027-01-20" });
    expect(set({ exDividendDate: at("2027-01-04"), dividendDate: at("2026-10-21") })).toEqual({ ex: "2027-01-04", paid: null });
    expect(set({})).toBeNull();
  });
  it("lists holders of a real stake, and insiders' own purchases and sales of the past year", () => {
    const profile = parseProfile(answer(), NOW)!;
    expect(profile.holders).toEqual([{ name: "Blackrock Inc.", pct: 7.96, as_of: "2026-09-30" }]);
    expect(profile.insider_trades).toEqual([{ date: "2026-12-22", name: "Newstead Jennifer", role: "General Counsel", kind: "sold", shares: 2480, value: 855_699 }]);
  });
  it("links company reports to the SEC's own folder and leaves out exchange notices", () => {
    expect(parseProfile(answer(), NOW)!.filings).toEqual([{ date: "2026-11-03", type: "10-K", title: "Periodic Financial Reports", url: "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/" }]);
    expect(secFolder("https://example.com/not-a-filing")).toBeNull();
  });
  it("is null when nothing answered, and refuses a website that is not a web address", () => {
    expect(parseProfile({ quoteSummary: { result: null } }, NOW)).toBeNull();
    expect(parseProfile({ status: 429 }, NOW)).toBeNull();
    expect(parseProfile(answer({ assetProfile: { country: "Japan", website: "javascript:alert(1)" } }), NOW)!.website).toBeNull();
  });
});
