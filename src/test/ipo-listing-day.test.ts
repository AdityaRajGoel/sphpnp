import { describe, expect, it } from "vitest";
import { ipoNameKey, listingFields, listingFigures, ownListingDay, peerListings } from "../../supabase/functions/_shared/ipo-listing-day";

const own = (columns: string[], rows: string[][]) => ({ title: "Listing Day Trading Information", lines: [], tables: [[["Price Details", ...columns], ...rows]] });
const bseOnly = own(["BSE SME"], [["Final Issue Price", "₹ 54.00"], ["Open", "₹ 56.00"], ["Low", "₹ 54.50"], ["High", "₹ 58.80"], ["Last Trade", "₹ 58.80"]]);
const both = own(["BSE", "NSE"], [["Final Issue Price", "₹ 177.00", "₹ 177.00"], ["Open", "₹ 221.05", "₹ 221.00"], ["Last Trade", "₹ 194.30", "₹ 194.37"]]);
const peersPage = (readOn: string, ltp: string) => ({
  read_on: readOn,
  sections: [{
    title: "Recently Listed IPOs in Civil Construction",
    lines: [],
    tables: [[
      ["Company", "Issue Type", "Issue Size", "Issue Price", "PE Ratio", "Listing Day Close", "Listing Gain/Loss %", "LTP"],
      ["Core4 Engineers Ltd.", "SME", "₹54.82 Cr", "₹93", "11.12", "₹78.12", "-16.00%", ltp],
    ]],
  }],
});

describe("ownListingDay", () => {
  it("reads a BSE-only listing", () => {
    expect(ownListingDay([bseOnly])).toEqual({ source: "own", exchange: "BSE SME", issue_price: 54, open: 56, close: 58.8 });
  });

  it("prefers the NSE column when both exchanges are shown", () => {
    expect(ownListingDay([both])).toMatchObject({ exchange: "NSE", open: 221, close: 194.37 });
  });

  it("is null without the table", () => {
    expect(ownListingDay([{ title: "IPO Details", lines: [], tables: [] }])).toBeNull();
  });
});

describe("peerListings and listingFigures", () => {
  it("names match across 'Ltd.' and 'IPO' spellings", () => {
    expect(ipoNameKey("Core4 Engineers Ltd.")).toBe(ipoNameKey("Core4 Engineers IPO"));
  });

  it("keeps the newest reading of a peer", () => {
    const peers = peerListings([peersPage("2026-12-01", "₹80.00"), peersPage("2026-12-10", "₹88.62")]);
    expect(peers.get("core4 engineers")).toEqual({ close: 78.12, latest: 88.62, issue_price: 93, read_on: "2026-12-10" });
  });

  it("falls back to a peer table when the issue's own page has no listing table", () => {
    const peers = peerListings([peersPage("2026-12-10", "₹88.62")]);
    const figures = listingFigures({ name: "Core4 Engineers", sections: [], issue_price: 93 }, peers)!;
    expect(figures).toMatchObject({ source: "peers", open: null, close: 78.12, latest: 88.62, latest_date: "2026-12-10" });
    const fields = listingFields(figures);
    expect(fields.listing_price).toBeNull();
    expect(fields.listing_gain_pct).toBeNull();
    expect(fields.listing_day_close_gain_pct).toBeCloseTo(-16, 1);
    expect(fields.gain_since_issue_pct).toBeCloseTo(-4.71, 1);
  });

  it("uses the own table first and adds the peer's last price", () => {
    const figures = listingFigures({ name: "Core4 Engineers", sections: [bseOnly], issue_price: 93 }, peerListings([peersPage("2026-12-10", "₹88.62")]))!;
    expect(figures).toMatchObject({ source: "own", exchange: "BSE SME", open: 56, latest: 88.62 });
    expect(listingFields(figures).listing_gain_pct).toBeCloseTo(3.7, 1);
  });

  it("is null when nothing names the issue", () => {
    expect(listingFigures({ name: "Unknown Co", sections: null, issue_price: 10 }, new Map())).toBeNull();
  });
});
