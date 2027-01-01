import { describe, it, expect } from "vitest";
import { listingPerformance, performanceBySlug, sharesSince, type EodBar, listingFigures, withoutLatestClose } from "../../supabase/functions/_shared/ipo-listing";

const link = { symbol: "DEEPA", ipo_slug: "deepa-jewellers", issue_price: 177, listing_date: "2026-09-08" };
const bars: EodBar[] = [
  { symbol: "DEEPA", trade_date: "2026-09-11", open: 210, close: 215 },
  { symbol: "DEEPA", trade_date: "2026-09-08", open: 200, close: 190 },
  { symbol: "DEEPA", trade_date: "2026-09-09", open: 191, close: 205 },
  { symbol: "OTHER", trade_date: "2026-09-08", open: 50, close: 50 },
];

describe("listingPerformance", () => {
  it("takes the listing-day open as the listing price and the newest close as the price today", () => {
    const p = listingPerformance(link, bars)!;
    expect(p.listing_price).toBe(200);
    expect(p.listing_gain_pct).toBeCloseTo((200 / 177 - 1) * 100, 10);
    expect(p.listing_day_close).toBe(190);
    expect(p.latest_close).toBe(215);
    expect(p.latest_close_date).toBe("2026-09-11");
    expect(p.gain_since_issue_pct).toBeCloseTo((215 / 177 - 1) * 100, 10);
  });

  it("refuses without an issue price, a listing bar, or when the first bar is a later session", () => {
    expect(listingPerformance({ ...link, issue_price: null }, bars)).toBeNull();
    expect(listingPerformance({ ...link, symbol: "NONE" }, bars)).toBeNull();
    expect(listingPerformance({ ...link, listing_date: "2026-08-20" }, bars)).toBeNull();
  });
});

describe("splits and bonus shares after the listing", () => {
  const action = (description: string, ex_date = "2026-09-10", action_type = "bonus") => ({ symbol: "DEEPA", ex_date, action_type, description });
  it("are counted in the change since the issue, not read as a fall", () => {
    const p = listingPerformance(link, [bars[1], { symbol: "DEEPA", trade_date: "2026-09-11", open: 41, close: 42 }], [action("BONUS 5:1")])!;
    expect([p.latest_close, p.shares_since_issue]).toEqual([42, 6]);
    expect(p.gain_since_issue_pct).toBeCloseTo((42 * 6 / 177 - 1) * 100, 10);
  });
  it("multiply when there are two, and one event listed twice counts once", () => {
    const split = action("Face Value Split (Sub-Division) - From Rs 10/- Per Share To Re 1/- Per Share", "2026-09-11", "split");
    expect(sharesSince([action("Bonus 1:1"), action("BONUS 1:1"), split], "DEEPA", "2026-09-08", "2026-09-12")).toBe(20);
  });
  it("leave the change out when the effect on the price is not known, and ignore dividends and older events", () => {
    expect(sharesSince([action("Rights 3:25 @ Premium Rs 1799/-", "2026-09-10", "rights")], "DEEPA", "2026-09-08", "2026-09-12")).toBeNull();
    expect(sharesSince([action("Dividend - Rs 2 Per Share", "2026-09-10", "dividend"), action("Bonus 1:1", "2026-09-08"), { ...action("Bonus 1:1"), symbol: "OTHER" }], "DEEPA", "2026-09-08", "2026-09-12")).toBe(1);
  });
});

describe("performanceBySlug", () => {
  it("keys by catalogue slug and skips unlinked filings", () => {
    const map = performanceBySlug([link, { symbol: "805TACA29", ipo_slug: null, issue_price: null, listing_date: "2026-09-10" }], bars);
    expect([...map.keys()]).toEqual(["deepa-jewellers"]);
  });
});

describe("the listing figures an IPO page shows", () => {
  const nse = listingPerformance({ symbol: "MANIKA", ipo_slug: "manika", issue_price: 43, listing_date: "2026-12-18" }, [
    { symbol: "MANIKA", trade_date: "2026-12-18", open: 45, close: 44 }, { symbol: "MANIKA", trade_date: "2026-12-24", open: 42, close: 41.6 },
  ]);
  const copied = { listing_price: 45, listing_gain_pct: 4.65, listing_day_close: 44, listing_day_close_gain_pct: 2.33, latest_close: 45.14, latest_close_date: "2026-12-19", gain_since_issue_pct: 4.98, listing_exchange: "BSE" };
  it("come from the exchange even when the catalogue has a listing price, so the last close is the last one", () => {
    const shown = listingFigures({ listing_price: 45.2, listing_gain_pct: 5.1 }, nse, copied);
    expect(shown).toMatchObject({ listing_price: 45, latest_close: 41.6, latest_close_date: "2026-12-24", listing_exchange: "NSE", nse_symbol: "MANIKA" });
    expect(shown.gain_since_issue_pct).toBeCloseTo(-3.26, 2);
  });
  it("fall back to the issue page for a listing NSE has no prices for, and keep the catalogue's price", () => {
    expect(listingFigures({ listing_price: 45.2, listing_gain_pct: 5.1 }, null, copied)).toMatchObject({ listing_price: 45.2, listing_gain_pct: 5.1, latest_close: 45.14, listing_exchange: "BSE", nse_symbol: null });
  });
  it("leave the last close out, rather than show an old one, when NSE's prices could not be read", () => {
    const shown = listingFigures({ listing_price: 45.2, listing_gain_pct: 5.1 }, null, withoutLatestClose(copied));
    expect(shown).toMatchObject({ listing_price: 45.2, listing_day_close: 44, latest_close: null, latest_close_date: null, gain_since_issue_pct: null });
    expect(withoutLatestClose(null)).toBeNull();
  });
  it("are empty before listing", () => {
    expect(Object.values(listingFigures({ listing_price: null, listing_gain_pct: null }, null, null)).every((v) => v === null)).toBe(true);
  });
});
