import { describe, it, expect } from "vitest";
import {
  giftNiftyDescription, giftNiftyLead, giftNiftyTitle, indexMetaDescription, indexPageTitle, stockMetaDescription,
} from "@/lib/seo-title";
import { MOVER_LISTS, moverMetaDescription } from "@/lib/market-movers";
import { ipoFaqItems, ipoGmpLead, ipoMetaDescription } from "@/lib/ipo-structured-data";
import type { Ipo } from "@/lib/ipo";

const TITLE_MAX = 60;
const inWindow = (s: string) => s.length >= 110 && s.length <= 160;

const gift = { last: 25412.5, change: 88.5, change_pct: 0.35, as_of: "2026-12-19T03:15:00.000Z" };

describe("GIFT Nifty meta", () => {
  it("puts the level, move and date in the title and the gap in the description", () => {
    const t = giftNiftyTitle(gift)!;
    expect(t).toMatch(/^GIFT Nifty Today: 25,412\.5 \(\+0\.35%\), 19 Dec$/);
    expect(t.length).toBeLessThanOrEqual(TITLE_MAX);
    const d = giftNiftyDescription(gift, 25352.3)!;
    expect(d).toContain("+88.5 (+0.35%) as of 8:45 am IST, +60.2 pts vs the Nifty 50's last close");
    expect(inWindow(d)).toBe(true);
  });
  it("returns null without a quote so the static strings stay", () => {
    expect(giftNiftyTitle(null)).toBeNull();
    expect(giftNiftyDescription(null, 1)).toBeNull();
    expect(giftNiftyLead(null)).toBeNull();
  });
  it("copes with a missing change, time and Nifty level", () => {
    const bare = { last: 100, change: null, change_pct: null, as_of: null };
    expect(giftNiftyTitle(bare)).toBe("GIFT Nifty Today: 100");
    expect(giftNiftyDescription(bare, null)).toBe("GIFT Nifty today: 100. Plus NSE pre-open movers in F&O stocks.");
  });
  it("states level and time in the lead", () => {
    expect(giftNiftyLead(gift)).toBe("GIFT Nifty is at 25,412.5 as of 8:45 am IST.");
  });
});

const ipo = {
  slug: "acme-ltd", name: "Acme Ltd", board: "mainboard", type: "Mainboard", status: "open",
  price_band_min: 100, price_band_max: 105, lot_size: 140, issue_size_crore: 500,
  open_date: "2026-12-16", close_date: "2026-12-18", listing_date: "2026-12-23",
  subscription_qib: null, subscription_nii: null, subscription_retail: null,
  listing_price: null, listing_gain_pct: null, data_as_of: "2026-12-18T05:00:00Z", gmp: 21,
} as unknown as Ipo;

describe("IPO GMP in meta", () => {
  it("leads with the unofficial GMP and keeps the disclaimer within 160", () => {
    const d = ipoMetaDescription(ipo);
    expect(d.startsWith("Unofficial GMP ₹21 (+20.0% of the upper band) on 18 Dec.")).toBe(true);
    expect(d.endsWith("Information only, not advice.")).toBe(true);
    expect(d).toContain("price band");
    expect(d.length).toBeLessThanOrEqual(160);
  });
  it("trims lower-priority facts for a long name", () => {
    const d = ipoMetaDescription({ ...ipo, name: "Infra Tech Limited" } as Ipo);
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d).toContain("Information only, not advice.");
    expect(d).toContain("price band");
  });
  it("has no GMP lead when unknown or already listed", () => {
    expect(ipoGmpLead({ ...ipo, gmp: null } as Ipo)).toBeNull();
    expect(ipoGmpLead({ ...ipo, status: "listed" } as Ipo)).toBeNull();
    expect(ipoMetaDescription({ ...ipo, gmp: null } as Ipo)).not.toContain("GMP ₹");
  });
  it("adds the FAQ only when GMP is known", () => {
    const q = "What is the unofficial GMP of the Acme Ltd IPO?";
    const item = ipoFaqItems(ipo).find((i) => i.question === q)!;
    expect(item.answer).toContain("₹21");
    expect(item.answer).toContain("18 Dec");
    expect(item.answer).toContain("GMP is unregulated and is not a guide to the listing price.");
    expect(ipoFaqItems({ ...ipo, gmp: null } as Ipo).some((i) => i.question === q)).toBe(false);
  });
});

describe("stockMetaDescription", () => {
  const h = { name: "Reliance Industries", symbol: "RELIANCE", price: 1402.5, change_pct: -0.42, updated_at: "2026-12-18T10:00:00Z" };
  it("builds the price sentence", () => {
    const d = stockMetaDescription(h)!;
    expect(d).toBe("Reliance Industries (NSE: RELIANCE) share price ₹1,402.5 (-0.42%) on 18 Dec: market cap, P/E, quarterly results, shareholding and peers.");
    expect(inWindow(d)).toBe(true);
  });
  it("pads a short name into the window and shortens a long one", () => {
    expect(inWindow(stockMetaDescription({ ...h, name: "TCS", symbol: "TCS" })!)).toBe(true);
    const long = stockMetaDescription({ ...h, name: "Housing Development Finance Corporation Limited Of India" });
    expect(long === null || inWindow(long)).toBe(true);
  });
  it("is null without a header or a price", () => {
    expect(stockMetaDescription(null)).toBeNull();
    expect(stockMetaDescription({ ...h, price: null })).toBeNull();
  });
});

describe("index page meta", () => {
  const f = { title: "Nifty 50", count: 50, close: 25100.4, changePct: 0.2, pe: 22.31, tradeDate: "2026-12-18" };
  it("titles with level, P/E and the count within 60", () => {
    expect(indexPageTitle(f)).toBe("Nifty 50 Today: Level, P/E and All 50 Stocks");
    const long = indexPageTitle({ ...f, title: "Nifty Financial Services 25/50" , count: 20 });
    expect(long.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(indexPageTitle({ ...f, title: "Nifty Smallcap 250", count: 250 }).length).toBeLessThanOrEqual(TITLE_MAX);
  });
  it("uses the data's year, never the clock's, without a close", () => {
    expect(indexPageTitle({ ...f, close: null, tradeDate: "2025-03-04" })).toBe("Nifty 50 Stocks List 2025: 50 Companies");
    expect(indexPageTitle({ ...f, close: null, tradeDate: null, count: 0 })).toBe("Nifty 50 Stocks List");
  });
  it("leads the description with the close and date", () => {
    const d = indexMetaDescription(f)!;
    expect(d.startsWith("Nifty 50 closed at 25,100.4 (+0.20%) on 18 Dec, P/E 22.31.")).toBe(true);
    expect(inWindow(d)).toBe(true);
    expect(indexMetaDescription({ ...f, close: null })).toBeNull();
  });
});

describe("mover pages", () => {
  const rows = [
    { symbol: "AAA", change_pct: 19.99, value_cr: 10 }, { symbol: "BBB", change_pct: 12.5, value_cr: 10 }, { symbol: "CCC", change_pct: 9.1, value_cr: 10 }, { symbol: "DDD", change_pct: 8, value_cr: 10 },
  ];
  const gainers = MOVER_LISTS.find((l) => l.slug === "top-gainers")!;
  it("keeps every SEO title within 60 characters and gainers as the spec says", () => {
    expect(gainers.seoTitle).toBe("Top Gainers Today: NSE Stocks Rising the Most");
    for (const l of MOVER_LISTS) expect(l.seoTitle.length, l.slug).toBeLessThanOrEqual(TITLE_MAX);
  });
  it("describes the first three rows", () => {
    const d = moverMetaDescription(gainers, rows, "2026-12-18T10:00:00Z")!;
    expect(d).toBe("Top NSE gainers on 18 Dec: AAA +19.99%, BBB +12.50%, CCC +9.10%. Price, volume and traded value for the top 20.");
  });
  it("keeps every list's description in the window, or null", () => {
    for (const l of MOVER_LISTS) {
      const d = moverMetaDescription(l, rows, "2026-12-18T10:00:00Z");
      expect(d === null || inWindow(d), l.slug).toBe(true);
    }
  });
  it("is null without three rows or a date", () => {
    expect(moverMetaDescription(gainers, rows.slice(0, 2), "2026-12-18T10:00:00Z")).toBeNull();
    expect(moverMetaDescription(gainers, rows, null)).toBeNull();
    expect(moverMetaDescription(gainers, [], null)).toBeNull();
  });
});
