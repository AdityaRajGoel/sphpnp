import { describe, it, expect, vi, beforeEach } from "vitest";

// Records every builder call so the server-side filters can be checked without a database.
const rec = vi.hoisted(() => ({ calls: [] as [string, unknown[]][], result: { data: [] as unknown[], error: null as { message: string } | null, count: 0 } }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = new Proxy({}, {
    get: (_t, prop: string) =>
      prop === "then"
        ? (resolve: (v: unknown) => void) => resolve(rec.result)
        : (...args: unknown[]) => { rec.calls.push([prop, args]); return chain; },
  });
  return { supabase: { from: (t: string) => { rec.calls.push(["from", [t]]); return chain; } } };
});

import {
  DEFAULT_FILTERS, aggregateInvestors, csvRows, dealValueCr, fetchDealsPage, fetchPricedDeals, filtersToParams,
  parseDealFilters, rangeStart, searchFilter, sortByValue, summariseDeals,
} from "@/lib/deals";
import type { Deal } from "@/lib/market-data";

const deal = (over: Partial<Deal>): Deal => ({
  deal_key: Math.random().toString(36), trade_date: "2026-12-01", kind: "bulk", symbol: "AFCONS", company: "Afcons", client: "ALPHA", side: "buy", quantity: 1_000_000, price: 100, ...over,
});

beforeEach(() => {
  rec.calls = [];
  rec.result = { data: [], error: null, count: 0 };
});

describe("dealValueCr", () => {
  it("is quantity × price in crore, null without a price", () => {
    expect(dealValueCr({ quantity: 1_155_926, price: 2216.5 })).toBeCloseTo(256.21, 2);
    expect(dealValueCr({ quantity: 16, price: null })).toBeNull();
  });
});

describe("rangeStart", () => {
  it("counts a week back in days and months back on the calendar", () => {
    expect(rangeStart("1w", "2026-12-11")).toBe("2026-12-04");
    expect(rangeStart("1m", "2026-12-11")).toBe("2026-11-11");
    expect(rangeStart("3m", "2026-12-11")).toBe("2026-09-11");
    expect(rangeStart("1w", "2027-01-03")).toBe("2026-12-27");
  });
  it("clamps to the end of a shorter month", () => {
    expect(rangeStart("1m", "2027-03-31")).toBe("2027-02-28");
    expect(rangeStart("1m", "2028-03-31")).toBe("2028-02-29");
    expect(rangeStart("3m", "2026-05-31")).toBe("2026-02-28");
  });
});

describe("URL filters", () => {
  it("round-trips and drops defaults", () => {
    const f = { ...DEFAULT_FILTERS, kind: "block" as const, q: "hdfc", sort: "value" as const };
    const p = filtersToParams(f);
    expect(p.toString()).toBe("kind=block&q=hdfc&sort=value");
    expect(parseDealFilters(p)).toEqual(f);
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe("");
  });
  it("ignores values it does not know", () => {
    expect(parseDealFilters(new URLSearchParams("range=10y&kind=x&side=hold&sort=drop&dir=up"))).toEqual(DEFAULT_FILTERS);
  });
});

describe("searchFilter", () => {
  it("searches symbol, company and client, with spaces as wildcards", () => {
    expect(searchFilter("  hdfc   mutual ")).toBe('symbol.ilike."%hdfc%mutual%",company.ilike."%hdfc%mutual%",client.ilike."%hdfc%mutual%"');
  });
  it("escapes LIKE wildcards, quotes and backslashes; drops PostgREST's * wildcard", () => {
    expect(searchFilter("a_b%")!.split(",")[0]).toBe('symbol.ilike."%a\\\\_b\\\\%%"');
    expect(searchFilter('x"y')!.split(",")[0]).toBe('symbol.ilike."%x\\"y%"');
    expect(searchFilter("m&m, (ltd)")!.split(",symbol")[0]).toContain('"%m&m,%(ltd)%"');
    expect(searchFilter("*")).toBeNull();
    expect(searchFilter("   ")).toBeNull();
  });
});

describe("fetchDealsPage", () => {
  it("filters, orders and pages on the server", async () => {
    rec.result = { data: [deal({})], error: null, count: 345 };
    const page = await fetchDealsPage({ ...DEFAULT_FILTERS, range: "1w", kind: "block", side: "sell", q: "sbi", sort: "quantity", dir: "asc" }, "2026-12-11", 2);
    expect(page.total).toBe(345);
    const names = rec.calls.map(([n]) => n);
    expect(names).toEqual(["from", "select", "gte", "eq", "eq", "or", "order", "order", "order", "range"]);
    expect(rec.calls).toContainEqual(["gte", ["trade_date", "2026-12-04"]]);
    expect(rec.calls).toContainEqual(["eq", ["kind", "block"]]);
    expect(rec.calls).toContainEqual(["eq", ["side", "sell"]]);
    expect(rec.calls).toContainEqual(["order", ["quantity", { ascending: true, nullsFirst: false }]]);
    expect(rec.calls).toContainEqual(["range", [200, 299]]);
  });
  it("reads each deal once across kinds, and NSE's own list for one kind", async () => {
    await fetchDealsPage(DEFAULT_FILTERS, "2026-12-11", 0);
    expect(rec.calls[0]).toEqual(["from", ["deals_once"]]);
    rec.calls = [];
    await fetchDealsPage({ ...DEFAULT_FILTERS, kind: "bulk" }, "2026-12-11", 0);
    expect(rec.calls[0]).toEqual(["from", ["deal_history"]]);
  });
  it("throws the database error", async () => {
    rec.result = { data: [], error: { message: "timeout" }, count: 0 };
    await expect(fetchDealsPage(DEFAULT_FILTERS, "2026-12-11", 0)).rejects.toThrow("timeout");
  });
});

describe("fetchPricedDeals", () => {
  it("reads bulk and block only, and nothing for short sales", async () => {
    await fetchPricedDeals(DEFAULT_FILTERS, "2026-12-11");
    expect(rec.calls).toContainEqual(["in", ["kind", ["bulk", "block"]]]);
    rec.calls = [];
    expect(await fetchPricedDeals({ ...DEFAULT_FILTERS, kind: "short" }, "2026-12-11")).toEqual([]);
    expect(rec.calls).toEqual([]);
  });
});

describe("aggregateInvestors", () => {
  it("ranks clients by gross value with their net, merging spacing variants", () => {
    const rows = [
      deal({ client: "DHARMAVATI  BHUTADA", side: "sell", quantity: 1_000_000, price: 100 }),
      deal({ client: "dharmavati bhutada", side: "buy", quantity: 200_000, price: 100, symbol: "X" }),
      deal({ client: "HDFC MUTUAL FUND", side: "buy", quantity: 500_000, price: 100 }),
      deal({ kind: "short", client: null, price: null }),
    ];
    const out = aggregateInvestors(rows);
    expect(out.map((r) => [r.client, r.grossCr, r.netCr, r.deals, r.stocks])).toEqual([
      ["DHARMAVATI BHUTADA", 12, -8, 2, 2],
      ["HDFC MUTUAL FUND", 5, 5, 1, 1],
    ]);
    expect(rows[0].client).toBe("DHARMAVATI  BHUTADA");
  });
});

describe("summariseDeals", () => {
  it("totals buying and selling apart and picks the latest deal of each kind, largest on the day", () => {
    const s = summariseDeals([
      deal({ trade_date: "2026-12-01", kind: "bulk", quantity: 10 }),
      deal({ trade_date: "2026-12-01", kind: "bulk", quantity: 20, symbol: "BIG" }),
      deal({ trade_date: "2026-11-30", kind: "bulk", quantity: 99 }),
      deal({ trade_date: "2026-12-08", kind: "block", symbol: "SHILPAMED", side: "sell" }),
    ]);
    expect(s.latestBulk?.symbol).toBe("BIG");
    expect(s.latestBlock?.symbol).toBe("SHILPAMED");
    expect(s.boughtCr).toBeCloseTo((10 + 20 + 99) * 100 / 1e7);
    expect(s.soldCr).toBeCloseTo(10);
    expect(summariseDeals([]).latestBulk).toBeNull();
  });
});

describe("sortByValue and csvRows", () => {
  it("sorts a copy by value and writes CSV cells", () => {
    const rows = [deal({ quantity: 1 }), deal({ quantity: 3 }), deal({ quantity: 2 })];
    expect(sortByValue(rows, "desc").map((d) => d.quantity)).toEqual([3, 2, 1]);
    expect(rows.map((d) => d.quantity)).toEqual([1, 3, 2]);
    expect(csvRows([deal({ kind: "short", client: null, side: "sell", quantity: 16, price: null })])[0]).toEqual(["2026-12-01", "AFCONS", "Afcons", null, "Short sale", "sell", 16, null, null]);
  });
});
