import { describe, it, expect, vi, beforeEach } from "vitest";

// Records every builder call and resolves each table's chain with that
// table's canned result, so getFoContracts() can be tested without a database.
type TableResult = { data: unknown[] | null; error: { message: string } | null };

const rec = vi.hoisted(() => ({
  calls: [] as [string, unknown[]][],
  results: {} as Record<string, TableResult>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => {
      rec.calls.push(["from", [t]]);
      const chain: Record<string, unknown> = new Proxy({}, {
        get: (_t, prop: string) =>
          prop === "then"
            ? (resolve: (v: unknown) => void) => resolve(rec.results[t] ?? { data: [], error: null })
            : (...args: unknown[]) => { rec.calls.push([prop, args]); return chain; },
      });
      return chain;
    },
  },
}));

import { INDEX_SYMBOLS, getFoContracts } from "@/lib/fo-contracts";

const lot = (symbol: string, over: Record<string, unknown> = {}) => ({
  symbol, underlying: symbol, lot_size: 100, ...over,
});
const chainRow = (symbol: string, spot: number | null, trade_date = "2026-12-11") => ({ symbol, spot, trade_date });

const setTable = (table: string, result: TableResult) => { rec.results[table] = result; };

beforeEach(() => {
  rec.calls = [];
  rec.results = {
    fo_lot_sizes: { data: [], error: null },
    option_chain_eod: { data: [], error: null },
  };
});

describe("INDEX_SYMBOLS", () => {
  it("recognises the index underlyings", () => {
    for (const symbol of ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "NIFTYNXT50", "SENSEX", "BANKEX"]) {
      expect(INDEX_SYMBOLS.has(symbol)).toBe(true);
    }
    expect([...INDEX_SYMBOLS].sort()).toEqual(
      ["BANKNIFTY", "BANKEX", "FINNIFTY", "MIDCPNIFTY", "NIFTY", "NIFTYNXT50", "SENSEX"].sort(),
    );
    expect(INDEX_SYMBOLS.size).toBe(7);
  });

  it("does not recognise stocks or differently-cased symbols", () => {
    for (const symbol of ["RELIANCE", "HDFCBANK", "TCS", "nifty", ""]) {
      expect(INDEX_SYMBOLS.has(symbol)).toBe(false);
    }
  });
});

describe("getFoContracts", () => {
  it("returns lots joined with the latest non-null spot, indexes first", async () => {
    setTable("fo_lot_sizes", {
      data: [
        lot("TCS", { underlying: null, lot_size: "550" }),
        lot("RELIANCE", { lot_size: 500 }),
        lot("SENSEX", { lot_size: 20 }),
        lot("NIFTY", { underlying: null, lot_size: 75 }),
        lot("BANKNIFTY", { lot_size: 35 }),
        lot("ZEROLOT", { lot_size: 0 }),
        lot("NEGALOT", { lot_size: -5 }),
      ],
      error: null,
    });
    setTable("option_chain_eod", {
      data: [
        chainRow("NIFTY", 26100),
        chainRow("NIFTY", 26000, "2026-12-10"),
        chainRow("RELIANCE", null),
        chainRow("RELIANCE", 2450.5, "2026-12-10"),
        chainRow("BANKNIFTY", null),
      ],
      error: null,
    });

    await expect(getFoContracts()).resolves.toEqual([
      { symbol: "BANKNIFTY", underlying: "BANKNIFTY", lot_size: 35, spot: null, spot_date: null, isIndex: true },
      { symbol: "NIFTY", underlying: "NIFTY", lot_size: 75, spot: 26100, spot_date: "2026-12-11", isIndex: true },
      { symbol: "SENSEX", underlying: "SENSEX", lot_size: 20, spot: null, spot_date: null, isIndex: true },
      { symbol: "RELIANCE", underlying: "RELIANCE", lot_size: 500, spot: 2450.5, spot_date: "2026-12-10", isIndex: false },
      { symbol: "TCS", underlying: "TCS", lot_size: 550, spot: null, spot_date: null, isIndex: false },
    ]);
  });

  it("queries lot sizes and the option-chain snapshot as implemented", async () => {
    await getFoContracts();
    expect(rec.calls).toEqual([
      ["from", ["fo_lot_sizes"]],
      ["select", ["symbol,underlying,lot_size"]],
      ["order", ["symbol"]],
      ["limit", [1000]],
      ["from", ["option_chain_eod"]],
      ["select", ["symbol,spot,trade_date"]],
      ["order", ["trade_date", { ascending: false }]],
      ["limit", [2000]],
    ]);
  });

  it("returns an empty list when there are no lot rows", async () => {
    setTable("fo_lot_sizes", { data: [], error: null });
    setTable("option_chain_eod", { data: [], error: null });
    await expect(getFoContracts()).resolves.toEqual([]);
  });

  it("returns an empty list when the lot query returns null data", async () => {
    setTable("fo_lot_sizes", { data: null, error: null });
    await expect(getFoContracts()).resolves.toEqual([]);
  });

  it("returns null spots when the chain query returns no rows", async () => {
    setTable("fo_lot_sizes", { data: [lot("NIFTY", { lot_size: 75 })], error: null });
    setTable("option_chain_eod", { data: null, error: null });
    await expect(getFoContracts()).resolves.toEqual([
      { symbol: "NIFTY", underlying: "NIFTY", lot_size: 75, spot: null, spot_date: null, isIndex: true },
    ]);
  });

  it("throws the lot-size error", async () => {
    setTable("fo_lot_sizes", { data: null, error: { message: "lot sizes unavailable" } });
    await expect(getFoContracts()).rejects.toThrow("lot sizes unavailable");
  });

  it("still returns contracts (with null spots) when only the chain query fails", async () => {
    // Characterises current behaviour: only lots.error is checked.
    setTable("fo_lot_sizes", { data: [lot("NIFTY", { lot_size: 75 })], error: null });
    setTable("option_chain_eod", { data: null, error: { message: "chain timeout" } });
    await expect(getFoContracts()).resolves.toEqual([
      { symbol: "NIFTY", underlying: "NIFTY", lot_size: 75, spot: null, spot_date: null, isIndex: true },
    ]);
  });
});
