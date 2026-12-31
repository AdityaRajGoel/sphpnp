import { describe, expect, it } from "vitest";
import { announcedUrl, auctionedUrl, parseAuctions } from "../../supabase/functions/_shared/us-auctions";

const row = (over: Record<string, string> = {}) => ({
  cusip: "912797WB9", type: "Bill", securityTerm: "6-Week", originalSecurityTerm: "26-Week", reopening: "Yes", cashManagementBill: "No",
  competitiveAuctionCloseDate: "2026-12-29T00:00:00", issueDate: "2026-12-31T00:00:00", maturityDate: "2027-02-11T00:00:00", offeringAmount: "90000000000",
  highRate: "4.240", investmentRate: "4.320", highYield: "", highDiscountMargin: "", bidToCoverRatio: "2.84",
  indirectBiddersCompetitiveParAwarded: "58466590000", directBiddersCompetitiveParAwarded: "1856000000", primaryDealersCompetitiveParAwarded: "26221600000", ...over,
});
const note = row({ cusip: "91282CSE2", type: "Note", securityTerm: "6-Year 11-Month", originalSecurityTerm: "7-Year", highRate: "", investmentRate: "", highYield: "4.985" });
const waiting = row({ cusip: "912797WS2", competitiveAuctionCloseDate: "2026-12-31T00:00:00", bidToCoverRatio: "", highRate: "", investmentRate: "" });
const TODAY = "2026-12-30";

describe("US Treasury auctions", () => {
  const out = parseAuctions([row(), note], [waiting, row()], TODAY);

  it("reads a bill's investment rate, the bids per dollar and the indirect share of competitive awards", () => {
    expect(out.results.find((r) => r.cusip === "912797WB9")).toEqual({
      cusip: "912797WB9", date: "2026-12-29", issued: "2026-12-31", matures: "2027-02-11", label: "6-Week bill", amount: 90, rate: 4.32, rateKind: "yield", cover: 2.84, indirect: 67.6,
    });
  });
  it("names a note by its original term, says it was reopened, and reads its yield", () => {
    expect(out.results.find((r) => r.cusip === "91282CSE2")).toMatchObject({ label: "7-Year note, reopened", rate: 4.985, rateKind: "yield" });
  });
  it("says what kind of rate a protected or floating-rate security has", () => {
    const made = parseAuctions([row({ type: "TIPS", highYield: "2.712" }), row({ type: "FRN", cusip: "B", highDiscountMargin: "0.075" })], [], TODAY);
    expect(made.results.map((r) => [r.rateKind, r.rate])).toEqual([["real", 2.712], ["margin", 0.075]]);
  });
  it("lists as coming only what is announced, not yet auctioned", () => {
    expect(out.coming.map((c) => c.cusip)).toEqual(["912797WS2"]);
    expect(out.coming[0]).toMatchObject({ date: "2026-12-31", amount: 90, label: "6-Week bill" });
  });
  it("skips an auction whose results are not published yet", () => {
    expect(parseAuctions([row(), waiting], [], TODAY).results).toHaveLength(1);
  });
  it("puts the newest result first", () => {
    const made = parseAuctions([row({ cusip: "A", competitiveAuctionCloseDate: "2026-12-01T00:00:00" }), row()], [], TODAY);
    expect(made.results.map((r) => r.date)).toEqual(["2026-12-29", "2026-12-01"]);
  });
  it("fails loudly on a changed format", () => {
    expect(() => parseAuctions({ error: 1 }, [], TODAY)).toThrow(/list/);
    expect(() => parseAuctions([], [], TODAY)).toThrow(/no results/);
    expect(() => parseAuctions([row({ competitiveAuctionCloseDate: "" })], [], TODAY)).toThrow(/competitiveAuctionCloseDate/);
    expect(() => parseAuctions([row({ offeringAmount: "lots" })], [], TODAY)).toThrow(/offeringAmount/);
    expect(() => parseAuctions([row({ investmentRate: "" })], [], TODAY)).toThrow(/investmentRate/);
    expect(() => parseAuctions([row({ indirectBiddersCompetitiveParAwarded: "" })], [], TODAY)).toThrow(/indirectBidders/);
  });
  it("asks for 120 days of results and 14 days of announcements", () => {
    expect(auctionedUrl).toContain("auctioned?format=json&days=120");
    expect(announcedUrl).toContain("announced?format=json&days=14");
  });
});
