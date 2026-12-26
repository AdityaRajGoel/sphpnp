import { describe, expect, it } from "vitest";
import { planIpoMerges, resolveSlug, type StoredIpo } from "../../supabase/functions/_shared/ipo-identity";
import { ipoMatchKey } from "../../supabase/functions/_shared/ipo-parse";

const stored = (slug: string, name: string, over: Partial<StoredIpo> = {}): StoredIpo => ({
  id: slug, slug, name, created_at: "2026-09-10", status: "listed",
  open_date: null, close_date: null, allotment_date: null, listing_date: null, price_band_min: null, price_band_max: null,
  lot_size: null, issue_size_crore: null, registrar: null, rhp_url: null, drhp_url: null, subscription_qib: null,
  subscription_nii: null, subscription_retail: null, listing_price: null, listing_gain_pct: null, detail_url: null, ...over,
});
const page = (name: string, id: number) => `https://www.chittorgarh.com/ipo/${name}/${id}/`;
const merged = (...rows: StoredIpo[]) => planIpoMerges(rows).merges.map((m) => [m.fromSlug, m.intoSlug]);

/* Pairs found in the catalogue on 26 December 2026. */
describe("duplicate IPO rows", () => {
  it("joins rows that link to the same source issue, whatever their names", () => {
    expect(merged(
      stored("lohia-corp", "Lohia Corp", { open_date: "2026-07-23", price_band_max: 425, detail_url: page("lohia-corp-ipo", 2574) }),
      stored("lohia", "Lohia", { created_at: "2026-12-11", open_date: "2026-07-23", price_band_max: 425, detail_url: page("lohia-ipo", 2574) }),
    )).toEqual([["lohia", "lohia-corp"]]);
  });
  it("keeps different source issues of similar names apart", () => {
    expect(merged(
      stored("tata-capital", "Tata Capital", { detail_url: page("tata-capital-ipo", 1) }),
      stored("tata-capital-housing", "Tata Capital Housing Finance", { created_at: "2026-10-01", detail_url: page("tata-capital-housing-ipo", 2) }),
    )).toEqual([]);
  });
  it("writes an incoming issue to the row that has its source issue", () => {
    const survivors = [stored("lohia-corp", "Lohia Corp", { open_date: "2026-07-23", price_band_max: 425, detail_url: page("lohia-corp-ipo", 2574) })];
    expect(resolveSlug({ slug: "lohia", name: "Lohia", open_date: "2026-07-23", detail_url: page("lohia-ipo", 2574) }, survivors)).toBe("lohia-corp");
  });
  it("matches a short name whose last word loses its plural", () => {
    expect(merged(
      stored("nityas-gems-jewellery", "Nityas Gems & Jewellery", { open_date: "2026-09-30", price_band_max: 75, lot_size: 200 }),
      stored("nityas-gems", "Nityas Gems", { created_at: "2026-10-05", status: "open", price_band_max: 75 }),
    )).toEqual([["nityas-gems", "nityas-gems-jewellery"]]);
  });
  it("matches a short name by the same opening and closing dates when it has no price", () => {
    expect(merged(
      stored("mehta-hitech-industries", "Mehta Hitech Industries", { open_date: "2026-12-08", close_date: "2026-12-10", price_band_max: 240 }),
      stored("mehta-hitech", "Mehta Hitech", { created_at: "2026-12-02T01:00:00Z", status: "upcoming", open_date: "2026-12-08", close_date: "2026-12-10" }),
    )).toEqual([["mehta-hitech", "mehta-hitech-industries"]]);
  });
  it("does not match a short name on nothing but its first words", () => {
    expect(merged(
      stored("tata-capital-housing-finance", "Tata Capital Housing Finance", { open_date: "2026-12-08", price_band_max: 240 }),
      stored("tata-capital", "Tata Capital", { created_at: "2026-10-01" }),
    )).toEqual([]);
  });
  it("reads Business and Businesses, and a doubled InvIT, as one name", () => {
    expect(ipoMatchKey("Zetwerk Manufacturing Businesses")).toBe(ipoMatchKey("Zetwerk Manufacturing Business"));
    expect(ipoMatchKey("NDR InvIT Trust InvIT")).toBe(ipoMatchKey("NDR InvIT Trust"));
    expect(ipoMatchKey("Bharat Highways InvIT")).not.toBe(ipoMatchKey("Bharat Highways"));
  });
});
