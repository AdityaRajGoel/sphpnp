import { describe, expect, it } from "vitest";
import {
  actionEntries, bondEntries, companyEntries, countLines, dividendAmount, economyEntries, expiryEntries, filterKinds, groupDay, holidayEntries, ipoEntries, lockInEntries,
  mcxEntries, parseShow, showParam, tradingDaysFrom, withCompanies, worldEntries, largestNames,
} from "@/lib/market-calendar";
import { toIcs } from "@/lib/market-calendar-ics";

const FROM = "2026-12-30";
const TO = "2027-01-29";
const action = (over: Record<string, unknown>) => ({ symbol: "IOC", ex_date: "2026-12-30", action_type: "dividend", value: 3, description: "Interim Dividend - Rs 3 Per Share", ...over });

describe("dividendAmount", () => {
  it("reads one figure, including Re 1 where the stored value is empty", () => {
    expect(dividendAmount("Interim Dividend - Re 1 Per Share", null)).toBe(1);
    expect(dividendAmount("Interim Dividend - Rs 6/- Per Share", 6)).toBe(6);
  });
  it("gives nothing when two figures are named or none", () => {
    expect(dividendAmount("Dividend - Rs 2 Per Share/Special Dividend - Rs 3 Per Share", 2)).toBeNull();
    expect(dividendAmount("Dividend", null)).toBeNull();
  });
});

describe("actionEntries", () => {
  it("states the amount per share, drops bond interest and past dates and repeats", () => {
    const got = actionEntries([action({}), action({}), action({ symbol: "83GS2042", action_type: "other", description: "Interest Payment" }), action({ ex_date: "2026-12-29" })], [], FROM, TO);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: "dividends", text: "Ex-dividend: ₹3 a share", href: "/stock/IOC" });
  });
  it("puts splits, bonus, rights and buybacks together", () => {
    const got = actionEntries([action({ symbol: "A", action_type: "bonus", value: null, description: "Bonus 2:1" })], [], FROM, TO);
    expect(got[0]).toMatchObject({ kind: "actions", text: "Ex-date: Bonus 2:1" });
  });
  it("uses a trust's own payout row once", () => {
    const got = actionEntries([action({ symbol: "BIRET" })], [{ symbol: "BIRET", ex_date: "2026-12-30", amount: 5.5 }], FROM, TO);
    expect(got).toEqual([expect.objectContaining({ href: "/reits/BIRET", text: "Payout: ₹5.5 a unit" })]);
  });
});

describe("companyEntries", () => {
  it("splits results from other board meetings; a BSE-only company has no page link", () => {
    const row = (over: Record<string, unknown>) => ({ event_key: "k", symbol: "TCS", company: "TCS Limited", event_date: "2027-01-11", purpose: "Financial Results/Dividend", detail: null, source: "nse" as const, ...over });
    const got = companyEntries([row({}), row({ event_key: "b", symbol: null, company: "Small Co", purpose: "Fund Raising", source: "bse" })], FROM, TO);
    expect(got.map((e) => [e.kind, e.href])).toEqual(expect.arrayContaining([["results", "/stock/TCS"], ["meetings", null]]));
  });
});

describe("lockInEntries", () => {
  it("shows each of the two dates that falls in the window, and links to the IPO", () => {
    const row = { slug: "x", name: "X Ltd", issue_size_crore: 10, half_free_on: "2027-01-05", rest_free_on: "2027-03-06" };
    expect(lockInEntries([row], FROM, TO).map((e) => [e.date, e.kind, e.text, e.href])).toEqual([["2027-01-05", "ipos", "Lock-in ends for half of the anchor investors' shares", "/ipo/x"]]);
    expect(lockInEntries([{ ...row, half_free_on: null, rest_free_on: null }], FROM, TO)).toEqual([]);
  });
});

describe("ipoEntries", () => {
  const ipo = { slug: "x", name: "X Ltd", board: "sme", status: "open", open_date: "2026-12-28", close_date: "2026-12-30", allotment_date: "2026-12-31", listing_date: "2027-01-04", issue_size_crore: 10 };
  it("keeps only dates from today and marks allotment and listing as expected", () => {
    const got = ipoEntries([ipo], FROM, TO);
    expect(got.map((e) => [e.date, e.estimated])).toEqual([["2026-12-30", false], ["2026-12-31", true], ["2027-01-04", true]]);
  });
  it("leaves out a withdrawn issue", () => expect(ipoEntries([{ ...ipo, status: "withdrawn" }], FROM, TO)).toEqual([]));
});

describe("other sources", () => {
  it("names a treasury bill and a state bond and links their lists", () => {
    const got = bondEntries([
      { symbol: "91D311226", kind: "treasury_bill", issuer: "Government of India", coupon: null, matures_on: "2026-12-31" },
      { symbol: "743GJ27", kind: "state", issuer: "Gujarat", coupon: 7.43, matures_on: "2027-01-03" },
    ], FROM, TO);
    expect(got.map((e) => [e.name, e.href])).toEqual([["91-day treasury bill (91D311226)", "/bonds/treasury-bills"], ["Gujarat 7.43% 2027 (743GJ27)", "/bonds/state"]]);
  });
  it("marks an estimated foreign results date", () => {
    const got = worldEntries([{ symbol: "AAPL", market: "us", slug: "apple", name: "Apple", next_results: "2027-01-28", results_estimated: true, cap_usd: 5 }], FROM, TO);
    expect(got[0]).toMatchObject({ estimated: true, href: "/global-markets/us/apple", rank: 5 });
  });
  it("leaves out an Indian company's New York line, whose results are listed from its board notice", () => {
    expect(worldEntries([{ symbol: "IBN", market: "us", slug: "icici-bank", name: "ICICI Bank", next_results: "2027-01-14", results_estimated: true, cap_usd: 5 }], FROM, TO)).toEqual([]);
  });
  it("lists MCX and exchange expiries, holidays and releases inside the window only", () => {
    expect(mcxEntries([{ symbol: "GOLDTEN", expiry: "2026-12-31" }], FROM, TO)[0].name).toBe("Gold Ten");
    expect(expiryEntries(FROM, TO).every((e) => e.date >= FROM && e.date <= TO)).toBe(true);
    expect(holidayEntries(FROM, TO).map((e) => e.date)).toEqual(["2027-01-26"]);
    const economy = economyEntries(FROM, TO);
    expect(economy.find((e) => e.date === "2027-01-07")?.name).toBe("GDP First Advance Estimates, FY 2026-27");
    expect(economy.some((e) => e.estimated)).toBe(true);
  });
  it("returns nothing from empty tables", () => {
    expect([...actionEntries([], [], FROM, TO), ...bondEntries([], FROM, TO), ...ipoEntries([], FROM, TO)]).toEqual([]);
  });
});

describe("views", () => {
  const entries = actionEntries([action({ symbol: "SMALL", value: 1, description: "Dividend Rs 1" }), action({ symbol: "BIG" }), action({ symbol: "NEW" })], [], FROM, TO);
  const sized = withCompanies(entries, new Map([["BIG", { name: "Big Ltd", cap: 100 }], ["SMALL", { name: "Small Ltd", cap: 1 }]]));
  it("orders by market value with unknown sizes last, without changing the input", () => {
    expect(groupDay(sized)[0].entries.map((e) => e.name)).toEqual(["Big Ltd", "Small Ltd", "NEW"]);
    expect(entries[0].rank).toBeNull();
    expect(largestNames(sized, 2).map((e) => e.name)).toEqual(["Big Ltd", "Small Ltd"]);
  });
  it("counts in words and filters by kind", () => {
    expect(countLines(sized)).toEqual(["3 dividends and payouts"]);
    expect(countLines(sized.slice(0, 1))).toEqual(["1 dividend or payout"]);
    expect(filterKinds(sized, ["ipos"])).toEqual([]);
    expect(filterKinds(sized, [])).toHaveLength(3);
  });
  it("keeps the filter in the address, ignoring unknown words", () => {
    expect(parseShow("ipos,nonsense,dividends")).toEqual(["dividends", "ipos"]);
    expect(showParam(["dividends", "ipos"])).toBe("dividends,ipos");
    expect(parseShow(null)).toEqual([]);
  });
  it("takes the next five trading days, over a weekend and a holiday", () => {
    expect(tradingDaysFrom("2027-01-22", 3)).toEqual(["2027-01-22", "2027-01-25", "2027-01-27"]);
  });
});

describe("toIcs", () => {
  const ics = toIcs([{ id: "a", date: "2026-12-31", kind: "ipos", name: "A, B; C\\D", text: `line\nbreak ${"long ".repeat(30)}`, href: "/ipo/a", symbol: null, rank: null, estimated: true }], new Date("2026-12-30T00:00:00Z"));
  it("makes all-day events with escaped text and short lines", () => {
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n");
    expect(ics.replace(/\r\n /g, "")).toContain("SUMMARY:A\\, B\\; C\\\\D: line\\nbreak");
    expect(ics).toContain("(expected date)");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("is a valid empty calendar for no events", () => expect(toIcs([], new Date())).toContain("END:VCALENDAR"));
});
