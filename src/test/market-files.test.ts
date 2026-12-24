import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  num, isoDate, csvRows, parseIndexCloseAll, parseParticipantOi, parseNseBhavdataFull, parseBseBhavcopy, parsePledges,
  parseDeals, dealFromCsvCells, dealKey, parseNseIpos, priceRange, parseWeek52, parseMovers, parseConstituents, parseLotSizes, parseFoBan, parseAsm,
  parseGsm, weekdaysBack, ddmmyyyy, yyyymmdd, parseVariations, parseWeek52Live, parseBandHitters, parseBreadth,
  parseMarketStatus, parsePreOpen, parseGiftNiftyFutures, pickGiftNifty, withGiftNifty,
} from "../../supabase/functions/_shared/market-files";

/* NSE and BSE files and market JSON, captured 2026-09-11 (src/test/fixtures/nse-market). */

const text = (name: string) => readFileSync(`src/test/fixtures/nse-market/${name}`, "utf-8");
const json = (name: string) => JSON.parse(text(name));

describe("value readers", () => {
  it("reads the number forms the exchanges print", () => {
    expect(num(".2")).toBe(0.2);
    expect(num("-.44")).toBe(-0.44);
    expect(num("(227.13)")).toBe(-227.13);
    expect(num("12,479.22")).toBe(12479.22);
    expect(num("2.1386919E7")).toBe(21386919);
    expect(num("    45.04")).toBe(45.04);
    expect(num("-")).toBeNull();
  });

  it("reads the date forms the exchanges print", () => {
    expect(isoDate("10-09-2026")).toBe("2026-09-10");
    expect(isoDate("10-SEP-2026")).toBe("2026-09-10");
    expect(isoDate("Sep 10, 2026")).toBe("2026-09-10");
    expect(isoDate("11 Sep 2026")).toBe("2026-09-11");
    expect(isoDate("2026-09-10")).toBe("2026-09-10");
  });

  it("splits CSV honouring quotes", () => {
    expect(csvRows('"a, b",c\n"d ""e""",f')).toEqual([["a, b", "c"], ['d "e"', "f"]]);
  });

  it("names archive files by date and lists weekdays back", () => {
    expect(ddmmyyyy("2026-09-10")).toBe("10092026");
    expect(yyyymmdd("2026-09-10")).toBe("20260910");
    expect(weekdaysBack("2026-09-14", 3)).toEqual(["2026-09-14", "2026-09-11", "2026-09-10"]);
  });
});

describe("parseIndexCloseAll", () => {
  it("reads each index's close with its P/E, P/B and dividend yield", () => {
    const rows = parseIndexCloseAll(text("ind_close_all.csv"));
    expect(rows.length).toBeGreaterThan(50);
    expect(rows[0]).toEqual({
      index_name: "Nifty 50", trade_date: "2026-09-10", open: 23446.6, high: 23494.95, low: 23380.1, close: 23477.8,
      change_pct: 0.2, volume: 253250004, turnover_cr: 19852.15, pe: 19.85, pb: 2.84, div_yield: 1.21,
    });
  });
});

describe("parseParticipantOi", () => {
  it("dates the file from its title and reads each participant's positions", () => {
    const rows = parseParticipantOi(text("participant_oi.csv"));
    expect(rows.map((r) => r.client_type)).toEqual(["Client", "DII", "FII", "Pro", "Total"]);
    expect(rows[0]).toMatchObject({ trade_date: "2026-09-10", fut_idx_long: 286829, fut_idx_short: 55858, fut_stk_short: 214728, total_short: 9624565 });
  });
});

describe("daily prices", () => {
  it("reads NSE's full bhavcopy with delivery", () => {
    const rows = parseNseBhavdataFull(text("nse_bhavdata_full.csv"));
    expect(rows.find((r) => r.symbol === "INFY")).toMatchObject({ exchange: "NSE", series: "EQ", trade_date: "2026-09-10", open: 1039.6, close: 1036.5, volume: 8998529, deliv_pct: 58.35 });
  });

  it("reads BSE's bhavcopy for tracked scrips under their NSE symbol", () => {
    const rows = parseBseBhavcopy(text("bse_bhavcopy.csv"), new Map([["500002", "ABB"], ["500325", "RELIANCE"]]));
    expect(rows.map((r) => r.symbol).sort()).toEqual(["ABB", "RELIANCE"]);
    expect(rows.find((r) => r.symbol === "ABB")).toMatchObject({ exchange: "BSE", trade_date: "2026-09-10", close: 7330, prev_close: 7393.3 });
  });
});

describe("parsePledges", () => {
  it("reads the promoters' own pledge, not every share pledged in the depositories", () => {
    const rows = parsePledges(json("pledge.json"));
    expect(rows.find((r) => r.company === "Adani Enterprises Limited")).toMatchObject({
      shp_date: "2026-06-30", pledged_shares: 7700000, promoter_shares: 974234554, pledged_pct_of_promoter: 0.79, pledged_pct_of_total: 0.59,
    });
    // 1.6M shares sit pledged in the depositories, none of them by its promoters.
    expect(rows.find((r) => r.company === "20 Microns Limited")).toMatchObject({ promoter_pct: 45.04, pledged_shares: 0, pledged_pct_of_promoter: 0 });
  });
});

describe("parseDeals", () => {
  it("keys each deal by its fields and reads its side", () => {
    const bulk = parseDeals(json("deals_bulk.json"), "bulk");
    expect(bulk[0]).toMatchObject({ trade_date: "2026-09-04", kind: "bulk", symbol: "AARADHYA", client: "NARESH KUMAR BANSAL", side: "sell", quantity: 350400, price: 105.05 });
    expect(new Set(bulk.map((d) => d.deal_key)).size).toBe(bulk.length);
    expect(parseDeals(json("deals_short.json"), "short")[0]).toMatchObject({ kind: "short", symbol: "ADANIENT", quantity: 311, side: "sell" });
  });
});

describe("deals from the daily CSV", () => {
  it("maps a bulk.csv row to the same deal, and the same deal_key, as the API row", () => {
    const api = parseDeals(json("deals_bulk.json"), "bulk")[0];
    const csv = dealFromCsvCells("bulk", ["04-Sep-2026", "AARADHYA", "Aaradhya Disposal Indus L", "NARESH  KUMAR BANSAL ", "SELL", "3,50,400", "105.05", "-"]);
    expect(csv).toMatchObject({ trade_date: "2026-09-04", kind: "bulk", symbol: "AARADHYA", side: "sell", quantity: 350400, price: 105.05, remarks: null });
    expect(csv!.deal_key).toBe(api.deal_key);
    expect(api.deal_key).toBe("2026-09-04|bulk|AARADHYA|NARESH KUMAR BANSAL|sell|350400|105.05");
    expect(dealKey(csv!)).toBe(csv!.deal_key);
  });

  it("skips the NO RECORDS placeholder row", () => {
    expect(dealFromCsvCells("block", ["NO RECORDS"])).toBeNull();
  });
});

describe("parseNseIpos", () => {
  const ipos = parseNseIpos(json("ipo_current.json"), json("ipo_upcoming.json"), json("ipo_past.json"), "2026-09-11");

  it("reads the exchange's price band and subscription so far", () => {
    expect(ipos.find((i) => i.symbol === "MPIMANIPAL")).toMatchObject({
      company: "Manipal Payment and Identity Solutions Limited", status: "open", issue_start: "2026-09-09", issue_end: "2026-09-11",
      price_band_min: 322, price_band_max: 339,
    });
    expect(ipos.find((i) => i.symbol === "MPIMANIPAL")!.subscription_times).toBeCloseTo(0.872, 3);
  });

  it("reads past issues and ranges", () => {
    expect(ipos.find((i) => i.symbol === "GLASSWALL")).toMatchObject({ status: "closed", price_band_max: 182 });
    expect(priceRange("Rs.40 to Rs.43")).toEqual([40, 43]);
    expect(priceRange("-")).toEqual([null, null]);
  });
});

describe("other NSE lists", () => {
  it("reads adjusted 52-week levels", () => {
    const rows = parseWeek52(text("wk52.csv"));
    expect(rows[0].as_of).toBe("2026-09-11");
    expect(rows.find((r) => r.symbol === "RELIANCE")?.adj_high).toBeGreaterThan(0);
  });

  it("reads movers by value and by volume", () => {
    expect(parseMovers(json("movers_value.json"), "value").movers[0]).toMatchObject({ symbol: "PINELABS", price: 198.85, change_pct: 14.83 });
    expect(parseMovers(json("movers_volume.json"), "volume").movers[0]).toMatchObject({ symbol: "KIRLOSIND", volume: 639315 });
  });

  it("reads an index's constituents", () => {
    const rows = parseConstituents(text("constituents_nifty50.csv"), "NIFTY 50");
    expect(rows).toHaveLength(50);
    expect(rows[0]).toMatchObject({ index_name: "NIFTY 50", symbol: "ADANIENT", industry: "Metals & Mining" });
  });

  it("reads the nearest month's F&O lot size", () => {
    const lots = parseLotSizes(text("fo_mktlots.csv"));
    expect(lots.find((l) => l.symbol === "NIFTY")?.lot_size).toBe(65);
    expect(lots.find((l) => l.symbol === "SYMBOL")).toBeUndefined();
  });

  it("reads the F&O ban list and ASM/GSM stages", () => {
    const ban = parseFoBan(text("fo_secban.csv"));
    expect(ban.map((b) => b.symbol)).toEqual(["BANDHANBNK", "INOXWIND", "KAYNES", "MANAPPURAM", "SAIL"]);
    expect(ban[0]).toMatchObject({ flag: "fo_ban", as_of: "2026-09-11" });
    const asm = parseAsm(json("asm.json"));
    expect(asm.some((a) => a.flag === "asm_long" && a.stage === "Stage I")).toBe(true);
    expect(asm.some((a) => a.flag === "asm_short")).toBe(true);
    expect(parseGsm(json("gsm.json"))[0]).toMatchObject({ flag: "gsm", symbol: "AGSTRA" });
  });
});

/* NSE live-analysis JSON, captured from the VPS after the close on 2026-09-28. */
describe("live market snapshots", () => {
  const close = "2026-09-28T10:30:00.000Z"; // 16:00 IST

  it("reads gainers and losers, turnover given in lakh", () => {
    const gainers = parseVariations(json("movers_gainers.json"));
    expect(gainers.as_of).toBe(close);
    expect(gainers.movers[0]).toMatchObject({ symbol: "RSYSTEMS", price: 282.74, change_pct: 20, volume: 61311130 });
    expect(gainers.movers[0].value_cr).toBeCloseTo(1633.94, 2);
    expect(parseVariations(json("movers_losers.json")).movers[0]).toMatchObject({ symbol: "KOTYARK", change_pct: -15.06 });
  });

  it("reads new 52-week highs from both price buckets", () => {
    const highs = parseWeek52Live(json("week52_high_live.json"));
    expect(highs.as_of).toBe("2026-09-28T10:30:28.000Z");
    expect(highs.movers.map((m) => m.symbol)).toEqual(["3BBLACKBIO", "AARNAV", "IMPEXFERRO"]);
    expect(highs.movers[0]).toMatchObject({ name: "3B Blackbio Dx Limited", price: 1580.2 });
  });

  it("reads circuit hitters, volume in lakh shares and turnover in crore", () => {
    const upper = parseBandHitters(json("band_hitters.json"), "upper");
    expect(upper.as_of).toBe(close);
    expect(upper.movers[0]).toMatchObject({ symbol: "RSYSTEMS", price: 282.74, change_pct: 20, value_cr: 1633.9416145 });
    expect(upper.movers[0].volume).toBeCloseTo(61311130, 0);
    expect(parseBandHitters(json("band_hitters.json"), "lower").movers[0]).toMatchObject({ symbol: "LALITHAA", change_pct: -1.91 });
  });

  it("reads breadth across every traded stock", () => {
    expect(parseBreadth(json("stocks_traded.json"))).toEqual({ as_of: close, advances: 869, declines: 2716, unchanged: 91, total: 3676 });
  });

  it("reads GIFT Nifty and the Nifty's state", () => {
    expect(parseMarketStatus(json("market_status.json"))).toEqual({
      gift_nifty: { last: 22827.5, change: 3, change_pct: 0.01, expiry: "2026-09-29", as_of: "2026-09-28T11:43:00.000Z" },
      nifty: { last: 22780.25, change: -360.25, change_pct: -1.56, status: "Closed", as_of: "2026-09-28T10:00:00.000Z" },
    });
  });

  // 24 Dec 2026: api/marketStatus still answered 200, with every giftnifty field null.
  it("has no GIFT Nifty quote when NSE blanks the field", () => {
    const blank = { ...json("market_status.json"), giftnifty: { LASTPRICE: null, DAYCHANGE: null, EXPIRYDATE: null, TIMESTMP: null } };
    expect(parseMarketStatus(blank).gift_nifty).toBeNull();
    expect(parseMarketStatus(blank).nifty?.last).toBe(22780.25);
  });

  it("reads the near-month GIFT Nifty future from NSE IX, whatever order the contracts come in", () => {
    const rates = json("nseix_market_rate.json");
    const near = { last: 25368.5, change: 64, change_pct: 0.25, expiry: "2026-12-29", as_of: "2026-12-24T15:58:56.000Z" };
    expect(parseGiftNiftyFutures(rates, "2026-12-24")).toEqual(near);
    expect(parseGiftNiftyFutures({ data: [...rates.data].reverse() }, "2026-12-24")).toEqual(near);
    // Still the near month on its expiry day; the next contract the day after.
    expect(parseGiftNiftyFutures(rates, "2026-12-29")?.expiry).toBe("2026-12-29");
    expect(parseGiftNiftyFutures(rates, "2026-12-30")).toMatchObject({ last: 25489.5, expiry: "2027-01-25" });
  });

  it("ignores untraded contracts, options and other symbols on NSE IX", () => {
    const [jan, , feb] = json("nseix_market_rate.json").data;
    expect(parseGiftNiftyFutures({ data: [feb] }, "2026-12-24")).toBeNull();
    expect(parseGiftNiftyFutures({ data: [{ ...jan, SYMBOL: "BANKNIFTY" }, { ...jan, INSTRUMENTTYPE: "OPTIDX" }] }, "2026-12-24")).toBeNull();
    expect(parseGiftNiftyFutures({}, "2026-12-24")).toBeNull();
    expect(parseGiftNiftyFutures(null, "2026-12-24")).toBeNull();
  });

  it("keeps the newest GIFT Nifty quote, and the stored one only while it is recent", () => {
    const quote = (as_of: string | null, last = 1) => ({ last, change: null, change_pct: null, expiry: null, as_of });
    const now = Date.parse("2026-12-24T16:00:00Z");
    const older = quote("2026-12-24T10:00:00Z", 1), newer = quote("2026-12-24T15:58:56Z", 2);
    expect(pickGiftNifty([older, newer], null, now)).toBe(newer);
    expect(pickGiftNifty([null, newer], older, now)).toBe(newer);
    // Both sources down: the last good quote stays, dated, rather than an empty tile.
    expect(pickGiftNifty([null, null], older, now)).toBe(older);
    expect(pickGiftNifty([null, null], quote("2026-12-18T10:00:00Z"), now)).toBeNull();
    expect(pickGiftNifty([null, null], quote(null), now)).toBeNull();
    expect(pickGiftNifty([null, null], null, now)).toBeNull();
  });

  it("puts a newer GIFT Nifty quote into the stored status without touching the Nifty and VIX", () => {
    const quote = (as_of: string | null, last: number) => ({ last, change: null, change_pct: null, expiry: null, as_of });
    const nifty = { last: 25280.4, change: -245, change_pct: -0.96, status: "Closed", as_of: "2026-12-24T10:00:00Z" };
    const stored = { gift_nifty: quote("2026-12-24T10:10:00Z", 1), nifty, vix: { last: 12.66, change_pct: -3.19 } as never };
    const evening = quote("2026-12-24T15:58:56Z", 2);
    expect(withGiftNifty(stored, evening)).toEqual({ ...stored, gift_nifty: evening });
    expect(stored.gift_nifty.last).toBe(1);
    // Between sessions and on holidays NSE IX repeats its last quote: nothing to write.
    expect(withGiftNifty(stored, stored.gift_nifty)).toBeNull();
    expect(withGiftNifty(stored, quote(null, 3))).toBeNull();
    expect(withGiftNifty({ gift_nifty: null, nifty }, evening)).toEqual({ gift_nifty: evening, nifty });
    expect(withGiftNifty(null, evening)).toEqual({ gift_nifty: evening, nifty: null });
  });

  it("reads the pre-open session, turnover given in rupees", () => {
    const pre = parsePreOpen(json("pre_open_fo.json"));
    expect(pre).toMatchObject({ as_of: "2026-09-28T03:38:39.000Z", advances: 38, declines: 139, unchanged: 33 });
    expect(pre.movers[0]).toMatchObject({ symbol: "BLUESTARCO", price: 1585.7, change_pct: 1.32, volume: 9477 });
    expect(pre.movers[0].value_cr).toBeCloseTo(1.5028, 3);
  });

  it("returns empty lists, not errors, when NSE sends nothing", () => {
    expect(parseVariations({}).movers).toEqual([]);
    expect(parseBandHitters({}, "upper").movers).toEqual([]);
    expect(parseBreadth({})).toBeNull();
    expect(parseMarketStatus({})).toEqual({ gift_nifty: null, nifty: null });
    expect(parsePreOpen({ data: [], msg: "" }).movers).toEqual([]);
  });
});

describe("parseConstituents placeholders", () => {
  it("drops NSE's DUMMY rows for pending demergers", async () => {
    const { parseConstituents } = await import("../../supabase/functions/_shared/market-files");
    const csv = "Company Name,Industry,Symbol,Series,ISIN Code\nHEG Ltd.,Capital Goods,HEG,EQ,INE545A01024\nDummy HEG Ltd.,Capital Goods,DUMMYHEG,EQ,INE0XXX01010\n";
    expect(parseConstituents(csv, "NIFTY 500").map((r) => r.symbol)).toEqual(["HEG"]);
  });
});

/* NSE's December 2026 format: volume and value as text with units ("153.13 L", "6,453.11 Cr"), captured 2026-12-19. */
describe("movers with unit-formatted figures", () => {
  it("reads lakh and crore text in top gainers", () => {
    const raw = { allSec: { timestamp: "18-Dec-2026 16:00:00", data: [{ symbol: "BSE", ltp: 4317.1, perChange: 9.21, trade_quantity: "153.13 L", turnover: "6,453.11 Cr" }] } };
    const m = parseVariations(raw).movers[0];
    expect(m.volume).toBeCloseTo(15_313_000, 0);
    expect(m.value_cr).toBeCloseTo(6453.11, 2);
  });

  it("prefers the plain-number twins in most active by value", () => {
    const raw = { timestamp: "18-Dec-2026 16:00:00", data: [{ symbol: "BSE", lastPrice: 4317.1, pChange: 9.21, totalTradedVolume: "153.13 L", totalTradedValue: "6,453.11 Cr", totalTradedVolumecsv: 15313332, totalTradedValuecsv: 64531146714.6 }] };
    const m = parseMovers(raw, "value").movers[0];
    expect(m.volume).toBe(15313332);
    expect(m.value_cr).toBeCloseTo(6453.11, 2);
  });

  it("reads unit text in volume gainers", () => {
    const raw = { data: [{ symbol: "MIDCAPADD", companyName: "DSP Nifty Midcap 150 ETF", volume: "31.61 L", week1volChange: 5.94, ltp: 22.87, pChange: 0.26, turnover: "7.19 Cr" }] };
    const m = parseMovers(raw, "volume").movers[0];
    expect(m.volume).toBeCloseTo(3_161_000, 0);
    expect(m.value_cr).toBeCloseTo(7.19, 2);
    expect(m.volume_vs_week).toBeCloseTo(5.94, 2);
  });

  it("reads circuit hitters from the plain-number twins and text prices", () => {
    const raw = { upper: { AllSec: { data: [{ symbol: "SETL", ltp: "551.95", pChange: "   9.99", totalTradedVol: "26.62 L", turnover: "145.30 Cr", totalTradedVolcsv: 2662060, turnovercsv: 1453032209.8 }] } } };
    const m = parseBandHitters(raw, "upper").movers[0];
    expect(m).toMatchObject({ price: 551.95, change_pct: 9.99, volume: 2662060 });
    expect(m.value_cr).toBeCloseTo(145.3, 1);
  });

  it("still reads the older plain-number format", () => {
    expect(parseVariations({ allSec: { data: [{ symbol: "X", trade_quantity: 1000, turnover: 250 }] } }).movers[0]).toMatchObject({ volume: 1000, value_cr: 2.5 });
    expect(parseMovers({ data: [{ symbol: "X", totalTradedValue: 5e7, totalTradedVolume: 10 }] }, "value").movers[0]).toMatchObject({ volume: 10, value_cr: 5 });
  });
});
