import { describe, it, expect } from "vitest";
import { parseShareIssues, settleIssues } from "../../supabase/functions/_shared/nse-share-issues";

const pref = (o: Record<string, unknown> = {}) => ({
  appId: "10", nseSymbol: "AAA", nameOfTheCompany: "AAA Limited", dateOfAllotmentOfShares: "04-NOV-2026", dateOfListing: "30-DEC-2026",
  dateOfSubmission: "12-NOV-2026", totalNumOfSharesAllotted: "1000", offerPricePerSecurity: "9.45", amountRaised: "9450", revisedFlag: null, ...o,
});

describe("parseShareIssues", () => {
  it("reads a preferential row, which has no number of buyers", () => {
    expect(parseShareIssues({ data: [pref()] }, "preferential")).toEqual([{
      kind: "preferential", app_id: "10", symbol: "AAA", company: "AAA Limited", allotted_on: "2026-11-04", listed_on: "2026-12-30",
      submitted_on: "2026-11-12", shares: 1000, price: 9.45, amount: 9450, buyers: null, revised: false, filing_url: null,
    }]);
  });

  it("reads a QIP row under its own field names", () => {
    const qip = { appId: "7", nsesymbol: "BBB", companyName: "BBB Limited", dtOfAllotmentOfShares: "26-DEC-2026", noOfSharesAllotted: "200",
      issPricePerUnit: "50", finalAmountOfIssueSize: "10100", noOfAllottees: "65", xmlFileName: "https://nsearchives.nseindia.in/corporate/xbrl/QIP.xml" };
    expect(parseShareIssues({ data: [qip] }, "qip")[0]).toMatchObject({ kind: "qip", symbol: "BBB", shares: 200, price: 50, amount: 10100, buyers: 65, listed_on: null, filing_url: "https://nsearchives.nseindia.in/corporate/xbrl/QIP.xml" });
  });

  it("leaves the amount out when it is over 2% from shares times price", () => {
    const amount = (a: string) => parseShareIssues({ data: [pref({ amountRaised: a })] }, "preferential")[0].amount;
    expect(amount("9639")).toBe(9639);
    expect(amount("9640")).toBeNull();
    expect(amount("9450000")).toBeNull();
  });

  it("keeps one of a row filed twice: the one with a listing date", () => {
    const out = parseShareIssues({ data: [pref({ appId: "12", dateOfListing: null }), pref()] }, "preferential");
    expect(out.map((r) => r.app_id)).toEqual(["10"]);
  });

  it("keeps one row of an application sent twice with different figures", () => {
    const out = parseShareIssues({ data: [pref(), pref({ totalNumOfSharesAllotted: "900" })] }, "preferential");
    expect(out.map((r) => [r.app_id, r.shares])).toEqual([["10", 900]]);
  });

  it("lets a revised row replace the original", () => {
    const out = parseShareIssues({ data: [pref(), pref({ appId: "11", totalNumOfSharesAllotted: "900", revisedFlag: "Revised" })] }, "preferential");
    expect(out.map((r) => r.app_id)).toEqual(["11"]);
  });

  it("leaves another issue of the same day alone when one is revised", () => {
    const rows = [pref(), pref({ appId: "11", totalNumOfSharesAllotted: "50", offerPricePerSecurity: "20", amountRaised: "1000" }), pref({ appId: "12", totalNumOfSharesAllotted: "900", revisedFlag: "Revised" })];
    expect(parseShareIssues({ data: rows }, "preferential").map((r) => r.app_id).sort()).toEqual(["11", "12"]);
  });

  it("takes the filing with the same number of shares as the one revised", () => {
    const rows = [pref({ totalNumOfSharesAllotted: "100" }), pref({ appId: "11", totalNumOfSharesAllotted: "200" }), pref({ appId: "12", totalNumOfSharesAllotted: "200", revisedFlag: "Revised" })];
    expect(parseShareIssues({ data: rows }, "preferential").map((r) => r.app_id).sort()).toEqual(["10", "12"]);
  });

  it("removes nothing when a revision fits two issues, or when the flag says no", () => {
    const two = [pref({ totalNumOfSharesAllotted: "100" }), pref({ appId: "11", totalNumOfSharesAllotted: "200" })];
    expect(parseShareIssues({ data: [...two, pref({ appId: "12", totalNumOfSharesAllotted: "300", revisedFlag: "Revised" })] }, "preferential")).toHaveLength(3);
    expect(parseShareIssues({ data: [pref({ revisedFlag: "N" })] }, "preferential")[0].revised).toBe(false);
  });
});

describe("settleIssues", () => {
  const stored = (app_id: string, shares: number, listed_on: string | null = null, kind = "preferential") => ({ kind, app_id, symbol: "AAA", allotted_on: "2026-11-04", listed_on, shares, price: 9.45 });
  const incoming = (o: Record<string, unknown> = {}) => parseShareIssues({ data: [pref(o)] }, "preferential");

  it("removes the stored filing a new one repeats or corrects, and no other", () => {
    const held = [stored("8", 1000), stored("9", 5), stored("6", 1000, null, "qip")];
    expect(settleIssues(held, incoming()).remove).toEqual([{ kind: "preferential", app_id: "8" }]);
    expect(settleIssues([stored("8", 900), stored("6", 900, null, "qip")], incoming({ revisedFlag: "Revised" })).remove).toEqual([{ kind: "preferential", app_id: "8" }]);
  });

  it("keeps the stored filing that says when the shares were listed", () => {
    const { write, remove } = settleIssues([stored("8", 1000, "2026-12-30")], incoming({ dateOfListing: null }));
    expect([write, remove]).toEqual([[], []]);
  });

  it("does not look again for what a stored revision corrected", () => {
    const held = [stored("7", 100), stored("10", 1000)];
    expect(settleIssues(held, incoming({ revisedFlag: "Revised" })).remove).toEqual([]);
  });
});
