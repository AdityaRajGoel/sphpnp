import { describe, expect, it } from "vitest";
import { buildCalendar, countResultsByDay } from "@/lib/economy-calendar";

const cal = buildCalendar("2026-12-11", "2027-03-31");
const on = (cat: string) => cal.filter((e) => e.category === cat).map((e) => e.date);

describe("economy calendar", () => {
  it("is sorted and bounded by the window", () => {
    expect(cal.every((e, i) => i === 0 || cal[i - 1].date <= e.date)).toBe(true);
    expect(cal[0].date >= "2026-12-11" && cal.at(-1)!.date <= "2027-03-31").toBe(true);
  });
  it("keeps only RBI decisions inside the window", () => {
    expect(on("rbi")).toEqual(["2027-02-05"]);
  });
  it("derives NSE monthly expiry as the last Tuesday, a day earlier where that is a holiday", () => {
    expect(cal.filter((e) => e.category === "expiry" && e.title.startsWith("NSE")).map((e) => e.date)).toEqual(["2026-12-29", "2027-01-25", "2027-02-23", "2027-03-30"]);
    expect(cal.find((e) => e.date === "2027-01-25" && e.title.startsWith("NSE"))?.note).toBe("Moved from 2027-01-26 for a holiday"); // Republic Day
  });
  it("derives fortnight ends incl. a short February", () => {
    expect(on("nsdl")).toContain("2027-02-28");
    expect(on("nsdl")).toContain("2027-01-15");
  });
  it("flags weekend MoSPI dates", () => {
    expect(cal.find((e) => e.date === "2027-02-28" && e.category === "mospi")?.note).toMatch(/next working day/);
    expect(cal.find((e) => e.date === "2027-01-12")?.note).toBeUndefined();
  });
  it("counts results meetings per day, folding BSE repeats", () => {
    const ev = (key: string, company: string, source: "nse" | "bse", purpose: string) => ({ event_key: key, symbol: null, company, event_date: "2026-12-15", purpose, detail: null, source });
    const m = countResultsByDay([ev("1", "A Ltd", "nse", "Financial Results"), ev("2", "A Limited", "bse", "Financial Results"), ev("3", "B Ltd", "nse", "Dividend")]);
    expect(m.get("2026-12-15")).toBe(1);
  });
  it("adds results rows from the supplied counts", () => {
    expect(buildCalendar("2026-12-11", "2026-12-20", new Map([["2026-12-15", 12]])).find((e) => e.category === "results")?.title).toMatch(/^12 companies/);
  });
});
