import { describe, expect, it } from "vitest";
import { isBackfill, isDetailDue, readBeforeListing, type DetailRow } from "../../supabase/functions/_shared/ipo-detail-due";
import { widerBand } from "../../supabase/functions/_shared/ipo-price-band";

const now = Date.parse("2026-12-26T10:00:00Z");
const row = (over: Partial<DetailRow>): DetailRow => ({
  status: "listed", open_date: "2026-07-01", close_date: "2026-07-03", listing_date: "2026-07-08",
  details_fetched_at: null, details_attempted_at: null, subscription_as_of: null, news_fetched_at: null, ...over,
});

describe("isDetailDue", () => {
  it("picks up an old listing that was never read", () => {
    expect(isBackfill(row({}), now)).toBe(true);
    expect(isDetailDue(row({}), false, now)).toBe(true);
  });
  it("waits a week before trying an old listing again after a failure", () => {
    expect(isDetailDue(row({ details_attempted_at: "2026-12-24T10:00:00Z" }), false, now)).toBe(false);
    expect(isDetailDue(row({ details_attempted_at: "2026-12-18T10:00:00Z" }), false, now)).toBe(true);
  });
  it("leaves an old listing alone once its page is stored", () => {
    expect(isDetailDue(row({ details_fetched_at: "2026-09-20T10:00:00Z", details_attempted_at: "2026-09-20T10:00:00Z" }), false, now)).toBe(false);
  });
  it("still completes a recent listing, twice a day at most", () => {
    const recent = { open_date: "2026-12-09", close_date: "2026-12-11", listing_date: "2026-12-16" };
    expect(isBackfill(row(recent), now)).toBe(false);
    expect(isDetailDue(row({ ...recent, details_attempted_at: "2026-12-25T10:00:00Z" }), false, now)).toBe(true);
    expect(isDetailDue(row({ ...recent, details_attempted_at: "2026-12-26T04:00:00Z" }), false, now)).toBe(false);
  });
  it("re-reads an open issue every few hours and an upcoming one twice a day", () => {
    const open = { status: "open" as const, open_date: "2026-12-24", close_date: "2026-12-28", listing_date: null, details_fetched_at: "2026-12-26T06:00:00Z" };
    expect(isDetailDue(row({ ...open, details_attempted_at: "2026-12-26T06:00:00Z" }), false, now)).toBe(true);
    const upcoming = { ...open, status: "upcoming" as const, open_date: "2026-12-29", close_date: "2026-12-31" };
    expect(isDetailDue(row({ ...upcoming, details_attempted_at: "2026-12-26T06:00:00Z" }), false, now)).toBe(false);
  });
  it("reads a page again after listing day for the listing-day table", () => {
    const early = row({ listing_date: "2026-11-02", details_fetched_at: "2026-11-01T10:00:00Z", details_attempted_at: "2026-11-01T10:00:00Z" });
    expect(readBeforeListing(early, now)).toBe(true);
    expect(isDetailDue(early, false, now)).toBe(true);
  });
});

describe("widerBand", () => {
  const nse = { price_band_min: 545, price_band_max: 574 };
  it("adds the lower price when only the top is stored", () => {
    expect(widerBand({ price_band_min: 574, price_band_max: 574 }, nse)).toEqual(nse);
  });
  it("keeps the stored price when the tops differ, or nothing better is known", () => {
    expect(widerBand({ price_band_min: 570, price_band_max: 570 }, nse)).toEqual({ price_band_min: 570, price_band_max: 570 });
    expect(widerBand({ price_band_min: 63, price_band_max: 63 }, null)).toEqual({ price_band_min: 63, price_band_max: 63 });
    expect(widerBand({ price_band_min: 63, price_band_max: 63 }, { price_band_min: 0, price_band_max: 63 })).toEqual({ price_band_min: 63, price_band_max: 63 });
  });
  it("never narrows a real band", () => {
    expect(widerBand({ price_band_min: 540, price_band_max: 574 }, nse)).toEqual({ price_band_min: 540, price_band_max: 574 });
  });
});
