import { describe, expect, it } from "vitest";
import { hoursIn, indiaHoursBySeason, localHours, marketStatus, middayBreak, momentLabel, tradingDays, INDIA_ZONE } from "@/lib/market-hours";
import { marketBySlug } from "@/lib/market-pages";

const hours = (slug: string) => marketBySlug(slug)!.hours!;
const at = (iso: string) => Date.parse(iso);

describe("trading hours in Indian time", () => {
  it("follows the clock changes of the exchange's country", () => {
    expect(indiaHoursBySeason(hours("us"), 2026)).toEqual({ january: "8:00 pm to 2:30 am", july: "7:00 pm to 1:30 am" });
    expect(indiaHoursBySeason(hours("uk"), 2026)).toEqual({ january: "1:30 pm to 10:00 pm", july: "12:30 pm to 9:00 pm" });
    expect(indiaHoursBySeason(hours("australia"), 2026)).toEqual({ january: "4:30 am to 10:30 am", july: "5:30 am to 11:30 am" });
  });

  it("is the same all year where clocks do not change", () => {
    const { january, july } = indiaHoursBySeason(hours("japan"), 2026);
    expect(january).toBe("5:30 am to 12:00 pm");
    expect(july).toBe(january);
  });

  it("moves Mexico and Brazil with New York", () => {
    expect(localHours(hours("mexico"), at("2026-01-15T18:00:00Z"))).toBe("8:30 am to 3:00 pm");
    expect(localHours(hours("mexico"), at("2026-07-15T18:00:00Z"))).toBe("7:30 am to 2:00 pm");
    expect(localHours(hours("brazil"), at("2026-07-15T18:00:00Z"))).toBe("10:00 am to 5:00 pm");
    expect(localHours(hours("brazil"), at("2026-12-15T18:00:00Z"))).toBe("10:00 am to 6:00 pm");
  });

  it("names the trading days and the midday break", () => {
    expect(tradingDays(hours("saudi-arabia"))).toBe("Sunday to Thursday");
    expect(middayBreak(hours("japan"))).toBe("11:30 am to 12:30 pm");
    expect(middayBreak(hours("us"))).toBeNull();
    expect(hoursIn(hours("uae"), at("2026-12-28T06:00:00Z"), INDIA_ZONE)).toBe("11:30 am to 4:30 pm");
  });
});

describe("whether a market is open", () => {
  it("reads open, then closed until the next session", () => {
    expect(marketStatus(hours("us"), at("2026-12-22T15:00:00Z"))).toEqual({ state: "open", changesAt: at("2026-12-22T21:00:00Z") });
    expect(marketStatus(hours("us"), at("2026-12-22T21:00:00Z"))).toEqual({ state: "closed", changesAt: at("2026-12-23T14:30:00Z") });
  });

  it("skips the weekend, on the exchange's own weekend", () => {
    expect(marketStatus(hours("uk"), at("2026-12-26T12:00:00Z")).changesAt).toBe(at("2026-12-28T08:00:00Z"));
    // Riyadh trades on Sundays and rests on Fridays and Saturdays.
    expect(marketStatus(hours("saudi-arabia"), at("2026-12-27T08:00:00Z")).state).toBe("open");
    expect(marketStatus(hours("saudi-arabia"), at("2026-12-25T08:00:00Z")).changesAt).toBe(at("2026-12-27T07:00:00Z"));
  });

  it("reads the midday break, and Friday's shorter day", () => {
    expect(marketStatus(hours("japan"), at("2026-12-22T03:00:00Z"))).toEqual({ state: "break", changesAt: at("2026-12-22T03:30:00Z") });
    expect(marketStatus(hours("israel"), at("2026-12-24T14:00:00Z")).state).toBe("open");
    expect(marketStatus(hours("israel"), at("2026-12-25T14:00:00Z")).state).toBe("closed");
  });

  it("is right on the days around New York's clock change", () => {
    // 6 Mar 2026 opens at 14:30 UTC, 9 Mar at 13:30.
    expect(marketStatus(hours("us"), at("2026-03-06T13:45:00Z")).state).toBe("closed");
    expect(marketStatus(hours("us"), at("2026-03-09T13:45:00Z")).state).toBe("open");
  });

  it("reports a holiday when the last trade is from before today's open", () => {
    const now = at("2026-12-25T12:00:00Z");
    expect(marketStatus(hours("uk"), now, "2026-12-24T12:30:00Z").state).toBe("holiday");
    expect(marketStatus(hours("uk"), now, "2026-12-25T11:40:00Z").state).toBe("open");
    // The first hour is given the benefit of a delayed feed.
    expect(marketStatus(hours("uk"), at("2026-12-22T08:20:00Z"), "2026-12-21T16:30:00Z").state).toBe("open");
  });

  it("names the day unless the moment is later today", () => {
    expect(momentLabel(at("2026-12-28T06:00:00Z"), at("2026-12-27T09:00:00Z"), INDIA_ZONE)).toBe("Mon 11:30 am");
    expect(momentLabel(at("2026-12-28T06:00:00Z"), at("2026-12-28T02:00:00Z"), INDIA_ZONE)).toBe("11:30 am");
  });
});
