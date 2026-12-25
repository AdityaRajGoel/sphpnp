import { describe, expect, it } from "vitest";
import { holidayFaqs, marketDayAnswer } from "@/lib/market-day";

const at = (ist: string) => new Date(`${ist}+05:30`);

describe("is the stock market open today", () => {
  it("names the holiday and the next session", () => {
    expect(marketDayAnswer(at("2026-12-25T10:00:00"))).toBe("No. NSE and BSE are closed today, Friday, 25 December 2026, for Christmas. They next open on Monday, 28 December at 9:15 am.");
  });
  it("says weekend on a weekend", () => {
    expect(marketDayAnswer(at("2026-12-26T04:30:00"))).toBe("No. NSE and BSE are closed today, Saturday, 26 December 2026, for the weekend. They next open on Monday, 28 December at 9:15 am.");
  });
  it("gives the hours on a trading day, before, during and after the session", () => {
    for (const t of ["04:30", "11:00", "18:00"]) {
      expect(marketDayAnswer(at(`2026-12-28T${t}:00`))).toBe("Yes. NSE and BSE trade today, Monday, 28 December 2026, from 9:15 am to 3:30 pm.");
    }
  });
});

describe("holiday questions", () => {
  it("counts the year's weekday closures from the list", () => {
    const faqs = holidayFaqs(at("2026-12-26T04:30:00"), 2027);
    const count = faqs.find((f) => /how many/i.test(f.q))!;
    expect(count.q).toContain("2027");
    expect(count.a).toMatch(/^NSE and BSE are closed on 10 weekdays in 2027/);
    expect(count.a).toContain("Republic Day (26 January)");
  });
});
