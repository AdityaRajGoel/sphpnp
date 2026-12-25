import { describe, expect, it } from "vitest";
import { unlistedMetaDescription, unlistedPageTitle, unlistedSearchName } from "@/lib/unlisted-seo";

const zepto = { slug: "zepto", name: "Zepto", lotSize: 100, indicative: { price: 55.5, asOf: "2026-12-24" } };

describe("unlisted page titles", () => {
  it("uses the words people search for", () => {
    expect(unlistedPageTitle(zepto)).toBe("Zepto Unlisted Share Price, Lot Size & Financials");
  });

  it("uses the name a company is searched by", () => {
    expect(unlistedSearchName({ slug: "metropolitan-exchange", name: "Metropolitan Stock Exchange of India" })).toBe("MSEI");
    expect(unlistedPageTitle({ slug: "chennai-super-kings-cricket", name: "Chennai Super Kings Cricket Ltd (CSK)" })).toMatch(/^CSK Unlisted Share Price/);
  });

  it("drops legal words and a repeated bracket, and stays within 60 characters", () => {
    expect(unlistedSearchName({ slug: "x", name: "Greenzo Energy India Limited (GEIL)" })).toBe("Greenzo Energy India (GEIL)");
    expect(unlistedSearchName({ slug: "x", name: "Nayara Energy (Formerly Essar Oil)" })).toBe("Nayara Energy");
    for (const name of ["Carrier Airconditioning & Refrigeration", "Parag Parikh Financial Advisory Services Limited (PPFAS)", "Capgemini Technology Services India"]) {
      const title = unlistedPageTitle({ slug: "x", name });
      expect(title.length).toBeLessThanOrEqual(60);
      expect(title).toContain("Share Price");
    }
  });
});

describe("unlisted meta description", () => {
  it("gives the estimate with its date and lot, within the length results show", () => {
    const d = unlistedMetaDescription(zepto);
    expect(d).toContain("estimated market price ₹55.5 on 24 Dec");
    expect(d).toContain("lot of 100 shares");
    expect(d.length).toBeGreaterThanOrEqual(110);
    expect(d.length).toBeLessThanOrEqual(160);
  });

  it("states no price when none is current, and never claims stock or registration", () => {
    const d = unlistedMetaDescription({ slug: "x", name: "Carrier Airconditioning & Refrigeration", lotSize: null, indicative: null });
    expect(d).not.toMatch(/₹|availab|in stock|sebi/i);
    expect(d.length).toBeGreaterThanOrEqual(110);
    expect(d.length).toBeLessThanOrEqual(160);
  });
});
