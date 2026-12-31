import { describe, expect, it } from "vitest";
import { CENTRAL_BANKS } from "@/data/central-bank-meetings";
import { decisionsBetween, nextDecisions } from "@/lib/central-banks";
import { economyEntries } from "@/lib/market-calendar";
import { marketBySlug } from "@/lib/market-pages";

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

describe("central bank meeting list", () => {
  it.each(CENTRAL_BANKS)("$short has real weekdays of 2027, in order, once each", (bank) => {
    const days = bank.dates.map((d) => d.date);
    for (const day of days) {
      expect(day).toMatch(/^2027-\d\d-\d\d$/);
      expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10)).toBe(day);
      expect([1, 2, 3, 4, 5]).toContain(weekday(day));
    }
    expect(days).toEqual([...new Set(days)].sort());
  });

  it("points at a country page and the bank's own site", () => {
    for (const bank of CENTRAL_BANKS) {
      expect(marketBySlug(bank.slug)?.worldBank).toBeTruthy();
      expect(bank.source).toMatch(/^https:\/\/www\.(federalreserve\.gov|ecb\.europa\.eu|bankofengland\.co\.uk|boj\.or\.jp|rba\.gov\.au|bankofcanada\.ca|snb\.ch)\//);
      expect(bank.read).toBe("2026-12-30");
    }
  });

  it("holds as many meetings as each bank lists", () => {
    expect(Object.fromEntries(CENTRAL_BANKS.map((b) => [b.short, b.dates.length]))).toEqual({ Fed: 8, ECB: 8, BoE: 8, BoJ: 8, RBA: 8, BoC: 8, SNB: 4 });
  });
});

const next = (today: string, short: string) => nextDecisions(today).find((r) => r.bank.short === short)!;

describe("nextDecisions", () => {
  it("gives the next date and the one after", () => {
    expect(next("2026-12-30", "Fed")).toMatchObject({ next: { date: "2027-01-27", tentative: true }, after: { date: "2027-03-17" } });
    expect(next("2026-12-30", "ECB").next?.date).toBe("2027-02-04");
  });
  it("counts a decision due today as next, and moves on the day after", () => {
    expect(next("2027-03-18", "BoE").next?.date).toBe("2027-03-18");
    expect(next("2027-03-19", "BoE").next?.date).toBe("2027-04-29");
  });
  it("lists banks with the soonest first and finished ones last", () => {
    expect(nextDecisions("2026-12-30")[0].bank.short).toBe("BoJ");
    expect(nextDecisions("2027-12-17").at(-1)!.next).toBeNull();
  });
  it("says nothing is left once the year has run out", () => {
    expect(nextDecisions("2027-12-18").every((r) => r.next === null && r.after === null)).toBe(true);
    expect(next("2027-12-14", "RBA").after).toBeNull();
  });
});

describe("decisionsBetween and the calendar", () => {
  it("takes both ends of the window, in date order", () => {
    expect(decisionsBetween("2027-01-22", "2027-01-27").map((d) => `${d.bank.short} ${d.date}`)).toEqual(["BoJ 2027-01-22", "Fed 2027-01-27", "BoC 2027-01-27"]);
    expect(decisionsBetween("2028-01-01", "2028-02-01")).toEqual([]);
  });
  it("adds them to the economy dates, linked to the country and marked when tentative", () => {
    const entries = economyEntries("2026-12-30", "2027-01-29");
    expect(entries.find((e) => e.name === "US Federal Reserve")).toMatchObject({
      date: "2027-01-27", kind: "economy", text: "Interest rate decision", href: "/global-markets/us/economy", estimated: true, symbol: null,
    });
    expect(entries.find((e) => e.name === "Bank of Japan")).toMatchObject({ estimated: false, href: "/global-markets/japan/economy" });
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });
});
