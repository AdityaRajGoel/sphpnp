import { describe, expect, it } from "vitest";
import { parseDerivatives } from "../../supabase/functions/_shared/crypto-derivatives";

const future = (instrument_name: string, mark_price: number, open_interest: number) => ({ instrument_name, mark_price, open_interest, estimated_delivery_price: 50_000 });
const option = (strike: number, side: "C" | "P", open_interest: number, mark_iv: number, expiry = "29JAN27") =>
  ({ instrument_name: `BTC-${expiry}-${strike}-${side}`, open_interest, mark_iv, underlying_price: 50_400, estimated_delivery_price: 50_000 });
const futures = { result: [future("BTC-PERPETUAL", 50_010, 600e6), future("BTC-26MAR27", 50_500, 200e6), future("BTC-1JAN27", 50_005, 5e6), future("BTC-29DEC26", 50_000, 1e6)] };
const options = { result: [option(50_000, "C", 100, 40), option(50_000, "P", 50, 44), option(90_000, "C", 100, 90), option(40_000, "P", 70, 60)] };
const now = new Date("2026-12-30T10:00:00Z");

describe("Deribit's summaries", () => {
  const data = parseDerivatives("BTC", futures, options, now);
  it("lists futures by expiry against the index, leaving out ones that have expired", () => {
    expect(data.index).toBe(50_000);
    expect(data.perpetual).toEqual({ price: 50_010, openInterest: 600e6 });
    expect(data.futures.map((f) => f.expiry)).toEqual(["2027-01-01", "2027-03-26"]);
    expect(data.futures[1]).toMatchObject({ price: 50_500, premium: 1, openInterest: 200e6 });
    expect(data.futures[1].yearly).toBeCloseTo(4.24, 1);
  });
  it("does not stretch a day or two into a year", () => expect(data.futures[0].yearly).toBeNull());
  it("adds up calls and puts, and reads volatility at the strike nearest the price", () => {
    expect(data.options).toEqual([{ expiry: "2027-01-29", calls: 200, puts: 120, ratio: 0.6, iv: 42 }]);
  });
  it("fails loudly on a changed answer", () => {
    expect(() => parseDerivatives("BTC", { error: {} }, options, now)).toThrow(/Deribit/);
    expect(() => parseDerivatives("BTC", futures, { result: [{ instrument_name: "BTC-29JAN27-1-C" }] }, now)).toThrow(/Deribit/);
    expect(() => parseDerivatives("ETH", futures, options, now)).toThrow(/Deribit/);
    expect(() => parseDerivatives("BTC", { result: [future("BTC-26MAR27", 1, 1)] }, options, now)).toThrow(/perpetual/);
  });
});
