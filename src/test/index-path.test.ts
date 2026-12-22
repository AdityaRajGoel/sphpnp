import { describe, expect, it } from "vitest";
import { INDEX_NAMES, indexBySlug, indexPath } from "@/lib/market-lists";

describe("indexPath", () => {
  it("links every index with a member list to its own page", () => {
    for (const name of INDEX_NAMES) {
      const path = indexPath(name);
      expect(indexBySlug(path.replace("/indices/", ""))).toBe(name);
    }
  });

  it("accepts the mixed-case names index_valuation_daily stores", () => {
    expect(indexPath("Nifty Bank")).toBe("/indices/nifty-bank");
  });

  it("sends indices without a page to the hub, not to a 404", () => {
    expect(indexPath("Nifty Midcap 100")).toBe("/indices");
    expect(indexPath("NIFTY SMALLCAP 100")).toBe("/indices");
  });
});
