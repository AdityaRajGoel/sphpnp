import { describe, it, expect } from "vitest";
import { cardMode, countByDay, holidaysAmong, weekAheadDays } from "@/lib/pre-market";
import type { Holiday } from "@/lib/market-holidays";

const holidays: Holiday[] = [{ date: "2026-12-15", name: "Test holiday", exchanges: ["NSE"] }];
// 2026-12-14 is a Monday. IST = UTC + 5:30.
const ist = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);

describe("cardMode", () => {
  it("is before-bell ahead of the open on a trading day", () => {
    expect(cardMode(ist("2026-12-14", "07:00"), holidays)).toBe("before-bell");
    expect(cardMode(ist("2026-12-14", "09:14"), holidays)).toBe("before-bell");
  });
  it("is session from the open to the close", () => {
    expect(cardMode(ist("2026-12-14", "09:15"), holidays)).toBe("session");
    expect(cardMode(ist("2026-12-14", "15:30"), holidays)).toBe("session");
  });
  it("is week-ahead after the close, on weekends and on holidays", () => {
    expect(cardMode(ist("2026-12-14", "15:31"), holidays)).toBe("week-ahead");
    expect(cardMode(ist("2026-12-13", "08:00"), holidays)).toBe("week-ahead");
    expect(cardMode(ist("2026-12-15", "08:00"), holidays)).toBe("week-ahead");
  });
  it("reads the IST date, not the UTC one", () => {
    // 20:00 UTC Sunday is 01:30 IST Monday: before the bell.
    expect(cardMode(new Date("2026-12-13T20:00:00Z"), holidays)).toBe("before-bell");
  });
});

describe("weekAheadDays", () => {
  it("skips weekends and holidays and starts after the given day", () => {
    expect(weekAheadDays("2026-12-14", 5, holidays)).toEqual(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22"]);
  });
});

describe("countByDay and holidaysAmong", () => {
  it("counts per listed day, zero when none", () => {
    expect(countByDay([{ event_date: "2026-12-16" }, { event_date: "2026-12-16" }], ["2026-12-16", "2026-12-17"])).toEqual([
      { date: "2026-12-16", count: 2 }, { date: "2026-12-17", count: 0 },
    ]);
  });
  it("lists weekday holidays inside the span", () => {
    expect(holidaysAmong(["2026-12-14", "2026-12-16"], holidays).map((h) => h.date)).toEqual(["2026-12-15"]);
    expect(holidaysAmong([], holidays)).toEqual([]);
  });
});
