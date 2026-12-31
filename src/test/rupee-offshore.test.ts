import { describe, expect, it } from "vitest";
import { annualRate, parseDeals, pickFile, tenorMedian, withDay } from "../../supabase/functions/_shared/rupee-offshore";

const HEAD = ["Action type", "Event type", "Execution Timestamp", "Expiration Date", "Notional amount-Leg 1", "Notional amount-Leg 2", "Notional currency-Leg 1", "Notional currency-Leg 2", "Exchange rate", "Exchange rate basis", "UPI FISN"];
const line = (cells: string[]) => cells.map((c) => `"${c}"`).join(",");
type Deal = { action?: string; event?: string; day?: string; expiry?: string; rate?: string; basis?: string; fisn?: string; amount?: string };
const deal = ({ action = "NEWT", event = "TRAD", day = "2026-12-29", expiry = "2027-01-29", rate = "93.84", basis = "USD/INR", fisn = "NA/Fwd NDF INR USD", amount = "1,000,000" }: Deal = {}) =>
  line([action, event, `${day}T05:00:00Z`, expiry, "94,000,000", amount, "INR", "USD", rate, basis, fisn]);
const file = (lines: string[]) => [line(HEAD), ...lines].join("\n") + "\n";
const many = (n: number, d: Deal = {}) => Array.from({ length: n }, () => deal(d));

describe("the DTCC file", () => {
  const text = file([
    ...many(30), ...many(3, { rate: "100000" }), ...many(2, { action: "CORR", rate: "80" }), ...many(2, { event: "COMP", rate: "80" }),
    ...many(2, { day: "2026-11-26", rate: "80" }), ...many(2, { fisn: "NA/O Van NDF INR USD", rate: "80" }),
    deal({ rate: "0.010638", basis: "INR/USD", amount: "4,768,315,943+" }), ...many(24, { expiry: "2027-02-26" }),
  ]);
  const day = parseDeals(text, "2026-12-29");
  it("counts new trades of that day, turns a rate over and drops nonsense", () => {
    expect(day.expiries).toHaveLength(1);
    expect(day.expiries[0]).toMatchObject({ expiry: "2027-01-29", deals: 31, median: 93.84, low: 93.84, high: 93.84, usd: 30_000_000 + 4_768_315_943 });
  });
  it("fails loudly when a column is gone, or nothing has enough deals", () => {
    expect(() => parseDeals(text.replace("Exchange rate basis", "FX basis"), "2026-12-29")).toThrow(/Exchange rate basis/);
    expect(() => parseDeals(file(many(5)), "2026-12-29")).toThrow(/25/);
  });
});

describe("which file", () => {
  const entry = (day: string, rowCount: number) => ({ fileName: `CFTC_CUMULATIVE_FOREX_${day}.zip`, rowCount, fullFilePath: `https://x.s3.amazonaws.com/cftc/eod/CFTC_CUMULATIVE_FOREX_${day}.zip` });
  it("is the newest working day's, past the near-empty weekend ones", () => {
    expect(pickFile([entry("2026_12_25", 200), entry("2026_12_27", 27), entry("2026_12_24", 40_000)])).toMatchObject({ date: "2026-12-24" });
  });
  it("fails on an unknown list", () => {
    expect(() => pickFile({ files: [] })).toThrow(/DTCC/);
    expect(() => pickFile([entry("2026_12_27", 27)])).toThrow(/DTCC/);
  });
});

describe("tenors, spot and history", () => {
  const at = (expiry: string, median: number) => ({ expiry, median, low: median, high: median, deals: 30, usd: 1 });
  const day = { date: "2026-12-29", expiries: [at("2027-01-29", 93.84), at("2027-03-17", 94.3), at("2027-03-31", 94.43)] };
  it("takes the expiry nearest to one and to three months, if one is near", () => {
    expect([tenorMedian(day, 30), tenorMedian(day, 91), tenorMedian(day, 180)]).toEqual([93.84, 94.43, null]);
  });
  it("states the difference from spot in percent a year", () => expect(annualRate(93.84, 93.5, "2026-12-29", "2027-01-29")).toBeCloseTo(4.28, 1));
  it("gives no yearly figure for a date a few days off", () => expect(annualRate(93.63, 93.5, "2026-12-29", "2027-01-04")).toBeNull());
  it("adds a day to the history once, and keeps 260", () => {
    const old = Array.from({ length: 260 }, (_, i): [string, number, null] => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), 90, null]);
    const history = withDay([...old, ["2026-12-29", 1, 1]], day);
    expect(history).toHaveLength(260);
    expect(history.at(-1)).toEqual(["2026-12-29", 93.84, 94.43]);
    expect(history.filter(([d]) => d === "2026-12-29")).toHaveLength(1);
  });
});
