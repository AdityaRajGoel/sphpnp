import { describe, expect, it } from "vitest";
import { mcxMsDate, parseMcxCalendar, parseMcxIndices, parseMcxOptions, parseMcxSpot, parseMcxTraders } from "../../supabase/functions/_shared/mcx-extras";

// Trimmed rows of MCX's own responses on 10-11 Dec 2026 (samples in the MCX probe notes).
const optionRow = { Date: "12/10/2026", Symbol: "COPPER       ", ExpiryDate: "23DEC2026", Open: 1.53, High: 1.65, Low: 1.13, Close: 1.18, PreviousClose: 1.91, Volume: 901, Value: 30440.52, OpenInterest: 731, InstrumentName: "OPTFUT", StrikePrice: 1350, OptionType: "CE" };

describe("parseMcxOptions", () => {
  it("reads a bhavcopy option row: MM/DD/YYYY date, padded symbol, lots", () => {
    expect(parseMcxOptions([optionRow])).toEqual([{
      trade_date: "2026-12-10", symbol: "COPPER", expiry: "2026-12-23", option_type: "CE", strike: 1350,
      open: 1.53, high: 1.65, low: 1.13, close: 1.18, prev_close: 1.91, volume: 901, oi: 731, value_lacs: 30440.52,
    }]);
  });
  it("drops idle strikes, other instruments and malformed rows", () => {
    const idle = { ...optionRow, Volume: 0, OpenInterest: 0 };
    const fut = { ...optionRow, InstrumentName: "FUTCOM" };
    const bad = [{ ...optionRow, OptionType: "-" }, { ...optionRow, StrikePrice: 0 }, { ...optionRow, Date: "10 Dec 2026" }, { ...optionRow, Symbol: "<b>" }, { ...optionRow, Close: -1 }, null, "x"];
    expect(parseMcxOptions([idle, fut, ...bad])).toEqual([]);
    expect(parseMcxOptions({ not: "rows" })).toEqual([]);
  });
  it("keeps a strike that traded but holds no open interest", () => {
    expect(parseMcxOptions([{ ...optionRow, OpenInterest: 0 }])[0]).toMatchObject({ oi: 0, volume: 901 });
  });
});

describe("parseMcxSpot", () => {
  const spot = { symbol: "GOLD", unit: "10 GRMS", location: "AHMEDABAD", todaysSpotPrice: 126780.0, FormattedDate: "11 Dec 2026", FormattedTime: "17:11", change: 0.5 };
  it("reads price, centre and the IST quote time", () => {
    expect(parseMcxSpot([spot])).toEqual([{ trade_date: "2026-12-11", symbol: "GOLD", location: "AHMEDABAD", unit: "10 GRMS", price: 126780, change_pct: 0.5, quoted_at: "2026-12-11T17:11:00+05:30" }]);
  });
  it("keeps the starred centre name clean and drops unusable rows", () => {
    expect(parseMcxSpot([{ ...spot, symbol: "MENTHAOIL", location: "BARABANKI*" }])[0].location).toBe("BARABANKI*");
    expect(parseMcxSpot([{ ...spot, todaysSpotPrice: 0 }, { ...spot, FormattedDate: "yesterday" }, { ...spot, symbol: "no good" }])).toEqual([]);
  });
});

describe("parseMcxIndices", () => {
  const body = {
    Summary: { AsOn: "/Date(1796996518000)/" },
    Data: [{ Instrument_Code: "MCXMCXBULLDEX", Instrument_Display_Name: "MCX iCOMDEX Bullion", LTP: 26856.16, Open: 26842.76, High: 27095.3, Low: 26372.97, Close: 27077.4, NetChange: -221.24, PercentChange: -0.82 }],
  };
  it("dates the family by the response's AsOn (IST)", () => {
    expect(parseMcxIndices(body)).toEqual([{ trade_date: "2026-12-11", code: "MCXMCXBULLDEX", name: "MCX iCOMDEX Bullion", ltp: 26856.16, open: 26842.76, high: 27095.3, low: 26372.97, prev_close: 27077.4, net_change: -221.24, change_pct: -0.82 }]);
  });
  it("returns nothing without a usable date or rows", () => {
    expect(parseMcxIndices({ ...body, Summary: {} })).toEqual([]);
    expect(parseMcxIndices(null)).toEqual([]);
    expect(parseMcxIndices({ ...body, Data: [{ ...body.Data[0], LTP: 0 }] })).toEqual([]);
  });
});

describe("parseMcxCalendar", () => {
  const row = { InstrumentName: "FUTCOM", Product: "GOLD", ProductDate: "/Date(1801420200000)/", StartDate: "/Date(1771180200000)/", EndDate: "/Date(1801852199000)/", TenderStaggeredStartDate: "/Date(1801593000000)/", TenderStaggeredEndDate: "/Date(1801852199000)/" };
  it("reads expiry, listing day and the tender window as IST dates", () => {
    expect(parseMcxCalendar([row])).toEqual([{ symbol: "GOLD", expiry: "2027-02-05", contract_month: "2027-02-01", listed_from: "2026-02-16", tender_from: "2027-02-03", tender_to: "2027-02-05" }]);
  });
  it("keeps a contract with no tender window and drops options and bad dates", () => {
    expect(parseMcxCalendar([{ ...row, TenderStaggeredStartDate: null, TenderStaggeredEndDate: null }])[0]).toMatchObject({ tender_from: null, tender_to: null });
    expect(parseMcxCalendar([{ ...row, InstrumentName: "OPTFUT" }, { ...row, EndDate: "05 Feb 2027" }])).toEqual([]);
  });
});

describe("mcxMsDate", () => {
  it("converts IST-midnight epoch milliseconds to the IST date", () => {
    expect(mcxMsDate("/Date(1801420200000)/")).toBe("2027-02-01");
    expect(mcxMsDate("/Date(-62135596800000)/")).toBeNull();
    expect(mcxMsDate("2027-02-01")).toBeNull();
  });
});

describe("parseMcxTraders", () => {
  const item = (over: Record<string, unknown> = {}) => ({ Commodity: "GOLD", PercentageOfPropTradeToTTV: 62.93, PercentageOfClientTradeToTTV: 37.07, PercentageOfAlgoHFTTradeToTTV: 64.91, TotalTradeValueInCrores: 100392.24, TradingDateRaw: "2026-12-24T00:00:00", ...over });
  const page = (...items: unknown[]) => ({ IsSuccess: true, Data: { ProCLIDetailsItems: items } });

  it("reads each commodity's split from every page of a day", () => {
    expect(parseMcxTraders([page(item()), page(item({ Commodity: " crudeoil ", PercentageOfPropTradeToTTV: 50.59, PercentageOfClientTradeToTTV: 49.41 }))])).toEqual([
      { trade_date: "2026-12-24", symbol: "GOLD", value_crore: 100392.24, own_pct: 62.93, client_pct: 37.07, algo_pct: 64.91 },
      { trade_date: "2026-12-24", symbol: "CRUDEOIL", value_crore: 100392.24, own_pct: 50.59, client_pct: 49.41, algo_pct: 64.91 },
    ]);
  });
  it("drops commodities nobody traded and shares that do not add up to the whole", () => {
    expect(parseMcxTraders([page(item({ TotalTradeValueInCrores: 0 }), item({ PercentageOfClientTradeToTTV: 12 }), item({ PercentageOfAlgoHFTTradeToTTV: 140 }), item({ TradingDateRaw: null }))])).toEqual([]);
    expect(parseMcxTraders([null, { Data: null }, "x"])).toEqual([]);
    expect(parseMcxTraders(undefined)).toEqual([]);
  });
});
