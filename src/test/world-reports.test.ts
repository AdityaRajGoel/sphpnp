import { describe, expect, it } from "vitest";
import { CFTC_CONTRACTS, FUTURES_NAMES, oecdRatesUrl, parseGasStorage, parseMood, parseOecdRates, parsePositions, positionsUrl } from "../../supabase/functions/_shared/world-reports";
import { instrumentOf } from "../../supabase/functions/_shared/market-catalog";

const week = (code: string, date: string, open = "100") => ({
  cftc_contract_market_code: code, report_date_as_yyyy_mm_dd: `${date}T00:00:00.000`, open_interest_all: open,
  noncomm_positions_long_all: "60", noncomm_positions_short_all: "20", comm_positions_long_all: "30", comm_positions_short_all: "70",
});

describe("futures positions", () => {
  it("groups the weeks by contract, oldest first, and drops an incomplete one", () => {
    const parsed = parsePositions([week("088691", "2026-12-21"), week("088691", "2026-12-14"), week("084691", "2026-12-21", "n/a"), { odd: true }]);
    expect(parsed.get("088691")).toEqual([["2026-12-14", 100, 60, 20, 30, 70], ["2026-12-21", 100, 60, 20, 30, 70]]);
    expect(parsed.has("084691")).toBe(false);
    expect(parsePositions({ error: true }).size).toBe(0);
  });
  it("asks only for what the site has a page for, and names a contract that differs from its page", () => {
    for (const symbol of [...Object.keys(CFTC_CONTRACTS), ...Object.keys(FUTURES_NAMES)]) expect(instrumentOf(symbol), symbol).not.toBeNull();
    for (const [symbol] of Object.entries(CFTC_CONTRACTS).filter(([s]) => instrumentOf(s)?.market.slug === "currencies")) expect(FUTURES_NAMES[symbol], symbol).toBeTruthy();
    expect(decodeURIComponent(positionsUrl("2024-12-20"))).toContain("'088691'");
  });
});

describe("gas storage", () => {
  const report = { year_ago: "2025-12-18", series: [{ name: "total lower 48 states", calculated: { "5yr-avg": 3428, net_change: -101 }, data: [["2026-12-18", 3655], ["2026-12-11", 3756], ["2025-12-18", 3437]] }] };
  it("reads the total past the byte-order mark", () => {
    expect(parseGasStorage(`\uFEFF${JSON.stringify(report)}`)).toEqual({ week: "2026-12-18", stock: 3655, change: -101, year_ago: 3437, five_year: 3428 });
  });
  it("is null for anything else", () => {
    expect(parseGasStorage("<html>")).toBeNull();
    expect(parseGasStorage("{}")).toBeNull();
  });
});

describe("fear and greed", () => {
  it("dates each reading, oldest first, and refuses one off the scale", () => {
    expect(parseMood({ data: [{ value: "16", timestamp: "1798329600" }, { value: "15", timestamp: "1798243200" }, { value: "160", timestamp: "1798156800" }] })).toEqual([["2026-12-26", 15], ["2026-12-27", 16]]);
    expect(parseMood(null)).toEqual([]);
  });
});

describe("interest rates", () => {
  const head = "DATAFLOW,REF_AREA,FREQ,MEASURE,UNIT_MEASURE,TIME_PERIOD,OBS_VALUE,OBS_STATUS";
  it("reads each country's months, with the euro area under our code for it", () => {
    const rows = parseOecdRates([head, "X,EA20,M,IRLT,PA,2026-11,3.5591,A", "X,IND,M,IRSTCI,PA,2026-11,5.75,A", "X,TUR,M,IRLT,PA,2026-11,,M", "X,TUR,M,OTHER,PA,2026-11,1,A"].join("\n"));
    expect(rows).toEqual([{ series: "OECD10Y:EMU", period: "2026-11-01", value: 3.559 }, { series: "OECDON:IND", period: "2026-11-01", value: 5.75 }]);
  });
  it("reads the real exchange rate, which is an index and not a percentage", () => {
    expect(parseOecdRates([head, "X,IND,M,CCRE,IX,2026-11,97.123,A"].join("\n"))).toEqual([{ series: "OECDREER:IND", period: "2026-11-01", value: 97.123 }]);
    expect(oecdRatesUrl("CCRE", ["IND"], "2016-01")).toContain("/IND.M.CCRE.IX.....?");
  });
  it("finds nothing in an error page", () => {
    expect(parseOecdRates("Internal server error")).toEqual([]);
    expect(parseOecdRates("")).toEqual([]);
  });
  it("asks for the euro area as the OECD writes it", () => {
    expect(oecdRatesUrl("IRLT", ["IND", "EMU"], "2016-01")).toContain("/IND+EA20.M.IRLT.");
  });
});
