import { describe, expect, it } from "vitest";
import { eventHeadline, eventLabel, inTopic, orderYear, partiesOf, type StoredEvent } from "@/lib/company-events";
import { linesOfBusiness, mergeGroup, reachOf, tradeShares } from "@/lib/company-business";
import type { Business } from "../../supabase/functions/_shared/filing-business";
import type { Sustainability } from "../../supabase/functions/_shared/filing-sustainability";

const event = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: Math.random().toString(), symbol: "NBCC", company: "NBCC (India) Limited", kind: "order", event_date: "2026-12-01", filed_at: "2026-12-01T10:00:00Z",
  party: null, party_symbol: null, country: null, abroad: null, amount: null, pct: null, title: null, detail: null, timeline: null, is_update: false, extra: {}, source_url: "https://nsearchives.nseindia.com/x.xml", ...over,
});

describe("a plant that has not opened yet", () => {
  it("is expected to start, not started, when the notice gives a later date", () => {
    expect(eventLabel(event({ kind: "started", event_date: "2027-03-31", filed_at: "2026-12-23T13:13:23+00:00" }))).toBe("Expected to start");
    expect(eventLabel(event({ kind: "started", event_date: "2026-12-23", filed_at: "2026-12-23T13:13:23+00:00" }))).toBe("Started operating");
  });
});

describe("partiesOf", () => {
  it("adds up one customer's orders, however its name was typed, largest first", () => {
    const parties = partiesOf([
      event({ party: "NATIONAL HIGHWAYS AUTHORITY OF INDIA", amount: 5e9 }), event({ party: "National Highways Authority of India", amount: 1e9, event_date: "2026-12-20" }),
      event({ party: "Hindalco Industries Limited", party_symbol: "HINDALCO", amount: 9e9 }), event({ party: "Oil India Ltd" }),
    ]);
    expect(parties).toEqual([
      { name: "Hindalco Industries Limited", symbol: "HINDALCO", orders: 1, amount: 9e9, latest: "2026-12-01" },
      { name: "National Highways Authority of India", symbol: null, orders: 2, amount: 6e9, latest: "2026-12-20" },
      { name: "Oil India Ltd", symbol: null, orders: 1, amount: null, latest: "2026-12-01" },
    ]);
  });
  it("reads '&' and 'and' as one name", () => {
    expect(partiesOf([event({ party: "Ministry of Road Transport & Highways" }), event({ party: "Ministry of Road Transport and Highways" })])).toHaveLength(1);
  });
  it("leaves out orders that name nobody, changes to orders and updates", () => {
    expect(partiesOf([event({}), event({ kind: "order_changed", party: "A Limited" }), event({ party: "B Limited", is_update: true })])).toEqual([]);
  });
});

describe("orderYear", () => {
  it("counts a year of orders and totals the ones with a value", () => {
    const year = orderYear([event({ amount: 5e9, abroad: true }), event({ event_date: "2026-03-01" }), event({ event_date: "2025-11-01", amount: 9e9 }), event({ kind: "acquisition", amount: 7e9 })], "2026-12-28");
    expect(year).toEqual({ orders: 2, valued: 1, amount: 5e9, abroad: 1 });
  });
  it("is null for a company with no orders in the year", () => {
    expect(orderYear([event({ event_date: "2025-01-01" })], "2026-12-28")).toBeNull();
  });
});

describe("eventHeadline", () => {
  it("leads with the other party, then with what it is about", () => {
    expect(eventHeadline(event({ party: "HINDALCO INDUSTRIES LIMITED", title: "Smelter" }))).toEqual({ name: "Hindalco Industries Limited", text: "Smelter" });
    expect(eventHeadline(event({ title: "Smelter" }))).toEqual({ name: null, text: "Smelter" });
    expect(eventHeadline(event({ kind: "merger", party: "A Limited", title: "A Limited merges into B Limited", detail: "To save costs" }))).toEqual({ name: "A Limited merges into B Limited", text: "To save costs" });
  });
  it("does not say the same thing twice", () => {
    expect(eventHeadline(event({ kind: "acquisition", party: "A Limited", title: "Cement", detail: "Cement" }))).toEqual({ name: "A Limited", text: "Cement" });
  });
});

describe("inTopic", () => {
  it("sorts events into orders, deals and operations", () => {
    expect(inTopic(event({ kind: "order_changed" }), "orders")).toBe(true);
    expect(inTopic(event({ kind: "agreement" }), "deals")).toBe(true);
    expect(inTopic(event({ kind: "capacity" }), "operations")).toBe(true);
    expect(inTopic(event({ kind: "capacity" }), "all")).toBe(true);
    expect(inTopic(event({ kind: "capacity" }), "orders")).toBe(false);
  });
});

const business = (over: Partial<Business> = {}): Business => ({
  activities: [], customers: null, buying: { small_producers_pct: null, india_pct: null, traders_pct: null, traders: null, group_pct: null, payable_days: null },
  selling: { dealers_pct: null, dealers: null, top_dealers_pct: null, group_pct: null }, group_investments_pct: null, holdings: [], ...over,
});

describe("mergeGroup", () => {
  it("gives a company named in both reports once, with the stake", () => {
    const merged = mergeGroup([{ name: "Padget Electronics Private Limited", role: "subsidiary" }, { name: "Old JV Ltd", role: "joint_venture" }],
      [{ name: "PADGET ELECTRONICS PVT. LTD.", role: "subsidiary", pct: 100 }, { name: "New Co Limited", role: "associate", pct: 40 }, { name: "Odd Co", role: null, pct: 5 }]);
    expect(merged).toEqual([
      { name: "Padget Electronics Private Limited", role: "subsidiary", pct: 100 }, { name: "Old JV Ltd", role: "joint_venture", pct: null }, { name: "New Co Limited", role: "associate", pct: 40 },
    ]);
  });
});

describe("tradeShares", () => {
  it("lists only what was reported, with the year before", () => {
    const { sells, buys } = tradeShares(business({ selling: { dealers_pct: [61.2, 58], dealers: [2100, null], top_dealers_pct: null, group_pct: [0, 3] }, buying: { ...business().buying, payable_days: [72, 80] } }));
    expect(sells).toEqual([
      { key: "dealers", value: "61.2%", before: "58%", count: 2100 }, { key: "sold_to_group", value: "0%", before: "3%", count: null },
    ]);
    expect(buys).toEqual([{ key: "payable_days", value: "72 days", before: "80 days", count: null }]);
  });
  it("is empty for a report read before these figures were taken", () => {
    expect(tradeShares(undefined)).toEqual({ sells: [], buys: [] });
  });
});

describe("linesOfBusiness", () => {
  const report = (activities: [string, number | null][], products: [string, number | null][]) =>
    linesOfBusiness({ business: { activities: activities.map(([name, pct]) => ({ name, detail: null, pct })) }, products: products.map(([name, pct]) => ({ name, code: null, pct })) } as unknown as Parameters<typeof linesOfBusiness>[0]).map((l) => l.name);

  it("is empty when the products say the same thing under slightly other names", () => {
    expect(report([["Consumer Electronics", 54], ["Lighting", 7]], [["Consumer Electronics", 54], ["Lighting Solutions", 7]])).toEqual([]);
  });
  it("keeps the lines when the shares differ or were not given", () => {
    expect(report([["Refining", 60], ["Retail", 30]], [["Diesel", 40], ["Petrol", 20]])).toEqual(["Refining", "Retail"]);
    expect(report([["Refining", null], ["Retail", null]], [["Diesel", null], ["Petrol", null]])).toEqual(["Refining", "Retail"]);
  });
});

describe("reachOf", () => {
  const reach = { countries: 0, states: 28, exports_pct: 12.5, plants_india: 7, offices_india: 30, plants_abroad: 0, offices_abroad: 3 };
  it("treats a zero as a skipped question, except for exports", () => {
    expect(reachOf({ reach } as unknown as Sustainability)).toEqual({ countries: null, states: 28, exports: 12.5, sites: [{ place: "india", plants: 7, offices: 30 }, { place: "abroad", plants: null, offices: 3 }] });
  });
  it("is null when nothing was said", () => {
    expect(reachOf({ reach: { countries: 0, states: 0, exports_pct: null, plants_india: 0, offices_india: 0, plants_abroad: 0, offices_abroad: 0 } } as unknown as Sustainability)).toBeNull();
  });
});
