import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { eventLabel, orderYear, partiesOf, salesShare, type StoredEvent } from "@/lib/company-events";
import { countedOrders, isLowestBid } from "../../supabase/functions/_shared/order-rules";

let made = 0;
const order = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: `o${made++}`, symbol: "ASHOKA", company: "Ashoka Buildcon Limited", kind: "order", event_date: "2026-11-20", filed_at: "2026-11-20T10:00:00Z",
  party: null, party_symbol: null, country: null, abroad: null, amount: null, pct: null, title: null, detail: null, timeline: null, is_update: false, extra: {}, source_url: "https://nsearchives.nseindia.in/x.xml", ...over,
});
const NHAI = "National Highways Authority of India (NHAI)";

describe("countedOrders", () => {
  it("counts a contract once when the award and the signing are both announced", () => {
    const award = order({ party: "Rajasthan Metro Rail Corporation Ltd.", amount: 27_583_100_000 });
    const signed = order({ party: "Rajasthan Metro Rail Corporation Ltd", amount: 27_583_100_000, event_date: "2026-12-29" });
    expect(countedOrders([signed, award])).toEqual([award]);
  });
  it("matches on a long title when the customer is written another way, and on an amount too odd to be a coincidence", () => {
    const title = "The Company has secured 100 MW turnkey order from Indian Oil Corporation Limited";
    expect(countedOrders([order({ party: "Indian Oil", title, amount: 7.55e9 }), order({ party: "Terra Clean", title, amount: 7.55e9, event_date: "2026-11-24" })])).toHaveLength(1);
    expect(countedOrders([order({ party: "NER HQ", amount: 1_209_496_872 }), order({ party: "S&T, North Eastern Railway", amount: 1_209_496_872, event_date: "2026-12-15" })])).toHaveLength(1);
  });
  it("keeps two contracts whose titles only start alike", () => {
    const gail = order({ party: "GAIL (India) Limited", title: "The Total Contracted Quantity under the contract is 1,50,000 MMBTU.", amount: 4e8 });
    const nfl = order({ party: "National Fertilizers Limited", title: "The Total Contracted Quantity under the contract is 1,86,000 MMBTU.", amount: 4e8, event_date: "2026-11-30" });
    expect(countedOrders([gail, nfl])).toHaveLength(2);
  });
  it("keeps equal round amounts from different customers, same-day orders, other companies and old ones", () => {
    const a = order({ party: "Princeton Digital Group", amount: 1.5e9 });
    expect(countedOrders([a, order({ party: "Maharashtra Metro", amount: 1.5e9, event_date: "2026-12-09" })])).toHaveLength(2);
    expect(countedOrders([a, order({ party: "Princeton Digital Group", amount: 1.5e9 })])).toHaveLength(2);
    expect(countedOrders([a, order({ party: "Princeton Digital Group", amount: 1.5e9, event_date: "2026-12-09", symbol: "OTHER" })])).toHaveLength(2);
    expect(countedOrders([a, order({ party: "Princeton Digital Group", amount: 1.5e9, event_date: "2027-11-20" })])).toHaveLength(2);
  });
  it("counts once an award told in round crores and signed to the rupee, and only with the same customer and title", () => {
    const title = "Development of Satellite Township Phase-I, Package-3 (Group Housing 02) at Bemina, Srinagar";
    const award = order({ party: "NBCC (India) Limited", title, amount: 9_014_300_000, event_date: "2026-11-10" });
    const signed = { ...award, event_key: "signed", amount: 9_014_305_797, event_date: "2026-11-23" };
    expect(countedOrders([award, signed])).toEqual([award]);
    expect(countedOrders([award, { ...signed, party: "Gurugram Metro Rail Limited" }])).toHaveLength(2);
    expect(countedOrders([award, { ...signed, title: "Package-4 (Group Housing 03) at Bemina, Srinagar, with two years of upkeep" }])).toHaveLength(2);
    expect(countedOrders([award, { ...signed, amount: 9_200_000_000 }])).toHaveLength(2);
  });
  it("never merges orders that gave no value", () => {
    expect(countedOrders([order({ party: NHAI }), order({ party: NHAI, event_date: "2026-12-01" })])).toHaveLength(2);
  });
  it("counts an order whose notice also tells of the bid, and not a bid whose award is awaited", () => {
    expect(isLowestBid(order({ title: "The Company has received Letter of Award after having emerged as L1 bidder" }))).toBe(false);
    expect(isLowestBid(order({ title: "Declared L1 bidder and has been awarded the project" }))).toBe(false);
    expect(isLowestBid(order({ title: "Emerged as L1 bidder; letter of award awaited" }))).toBe(true);
    expect(isLowestBid(order({ title: "The Company is the L1 bidder for the project" }))).toBe(true);
  });
  it("leaves out a lowest bid, but not a project called LOT-1", () => {
    const bid = order({ title: "The Company has been emerged as L1 for following Projects", amount: 4.5e10 });
    expect(isLowestBid(bid)).toBe(true);
    expect(eventLabel(bid)).toBe("Lowest bidder");
    expect(countedOrders([bid])).toEqual([]);
    expect(isLowestBid(order({ title: "Letter of Award for a solar project under LOT-1 and LOT-2" }))).toBe(false);
  });
});

describe("company totals", () => {
  const twice = [order({ party: NHAI, amount: 1.465e10 }), order({ party: NHAI, amount: 1.465e10, event_date: "2026-12-05" })];
  it("add a repeated order up once", () => {
    expect(orderYear(twice, "2026-12-30")).toEqual({ orders: 1, valued: 1, amount: 1.465e10, abroad: 0 });
    expect(partiesOf(twice)).toMatchObject([{ orders: 1, amount: 1.465e10 }]);
  });
});

describe("salesShare", () => {
  const sales = { symbol: "ASHOKA", sales: 1e11, year_end: "2026-03-31" };
  it("puts an order against the year's sales and names the year", () => {
    expect(salesShare(order({ amount: 3.5e10 }), sales)).toBe("35% of FY26 sales");
    expect(salesShare(order({ amount: 2.34e9 }), sales)).toBe("2.3% of FY26 sales");
    expect(salesShare(order({ amount: 6.64e11 }), sales)).toBe("664% of FY26 sales");
    expect(salesShare(order({ amount: 1e7 }), sales)).toBe("Under 0.1% of FY26 sales");
  });
  it("names the month when the year does not end in March", () => {
    expect(salesShare(order({ amount: 1e10 }), { ...sales, year_end: "2025-12-31" })).toBe("10% of sales in the year to Dec 2025");
  });
  it("says nothing without both figures, or for anything but an order won", () => {
    expect(salesShare(order({}), sales)).toBeNull();
    expect(salesShare(order({ amount: 1e10 }), undefined)).toBeNull();
    expect(salesShare(order({ amount: 1e10, kind: "acquisition" }), sales)).toBeNull();
    expect(salesShare(order({ amount: 1e10, title: "Declared as lowest bidder" }), sales)).toBeNull();
  });
});
