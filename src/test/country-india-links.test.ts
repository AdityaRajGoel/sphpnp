import { describe, expect, it } from "vitest";
import { countryOrders, parentsIn, slugOfCountry } from "@/lib/country-india-links";
import type { StoredEvent } from "@/lib/company-events";

const order = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: "k", symbol: "A", company: "A Limited", kind: "order", event_date: "2026-12-01", filed_at: "2026-12-01T05:00:00Z",
  party: "Buyer Inc", party_symbol: null, country: "United States", abroad: true, amount: 12345678, pct: null,
  title: "Supply of parts", detail: null, timeline: null, is_update: false, extra: {}, source_url: "https://example.com/n.xml", ...over,
});

describe("slugOfCountry", () => {
  it("maps only exact, safe names", () => {
    expect(slugOfCountry("United States of America (USA)")).toBe("us");
    expect(slugOfCountry("United States")).toBe("us");
    expect(slugOfCountry("Dubai")).toBe("uae");
    expect(slugOfCountry(" Germany ")).toBe("germany");
    expect(slugOfCountry("Europe")).toBe("europe");
  });
  it("leaves regions, lists and countries without a page unmapped", () => {
    for (const name of ["Outside India", "Multinational", "Southeast Asia", "Nigeria", "Korea", "US and Canada", "constructor", null]) expect(slugOfCountry(name)).toBeNull();
  });
});

describe("parentsIn", () => {
  it("takes companies by the page of their main listing", () => {
    expect(parentsIn("japan").map((p) => p.symbol)).toContain("MARUTI");
    expect(parentsIn("us").map((p) => p.symbol)).not.toContain("MARUTI");
    expect(parentsIn("brazil")).toEqual([]);
  });
});

describe("countryOrders", () => {
  it("counts an order announced twice once, at the first notice", () => {
    const first = order({ event_key: "1" });
    const again = order({ event_key: "2", event_date: "2026-12-10", filed_at: "2026-12-10T05:00:00Z" });
    expect(countryOrders([again, first], "us").map((o) => o.event_key)).toEqual(["1"]);
  });
  it("leaves out bids, updates, other countries and orders at home; newest first", () => {
    const rows = [
      order({ event_key: "old", symbol: "B" }),
      order({ event_key: "new", symbol: "C", filed_at: "2026-12-20T05:00:00Z", amount: null }),
      order({ event_key: "bid", symbol: "D", title: "Company has emerged as L1 bidder" }),
      order({ event_key: "upd", symbol: "E", is_update: true }),
      order({ event_key: "de", symbol: "F", country: "Germany" }),
      order({ event_key: "in", symbol: "G", country: "India", abroad: false }),
    ];
    expect(countryOrders(rows, "us").map((o) => o.event_key)).toEqual(["new", "old"]);
    expect(countryOrders([], "us")).toEqual([]);
  });
});
