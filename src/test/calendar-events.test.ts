import { describe, it, expect } from "vitest";
import { dedupeCalendarEvents } from "@/lib/calendar-events";

const ev = (symbol: string | null, company: string, purpose: string, date = "2026-12-21") => ({ symbol, company, event_date: date, purpose });

describe("dedupeCalendarEvents", () => {
  it("drops an exact repeat", () => {
    const out = dedupeCalendarEvents([ev("TRAVELPLUS", "Travel Plus Ltd", "Financial Results"), ev("TRAVELPLUS", "Travel Plus Ltd", "Financial Results")]);
    expect(out).toHaveLength(1);
  });
  it("merges a symbol row with a name-only row, keeping the symbol", () => {
    const out = dedupeCalendarEvents([
      ev(null, "Nagarjuna Fertilizers and Chemicals Limited", "Financial Results", "2026-12-19"),
      ev("NAGAFERT", "Nagarjuna Fertilizers & Chemicals Ltd", "Results", "2026-12-19"),
    ]);
    expect(out.map((e) => e.symbol)).toEqual(["NAGAFERT"]);
  });
  it("keeps different purposes and different days", () => {
    const out = dedupeCalendarEvents([ev("ABC", "Abc Ltd", "Dividend"), ev("ABC", "Abc Ltd", "Financial Results"), ev("ABC", "Abc Ltd", "Dividend", "2026-12-22")]);
    expect(out).toHaveLength(3);
  });
  it("keeps the original order", () => {
    const out = dedupeCalendarEvents([ev(null, "Zeta Industries Ltd", "Results"), ev("ALPHA", "Alpha Ltd", "Results")]);
    expect(out.map((e) => e.company)).toEqual(["Zeta Industries Ltd", "Alpha Ltd"]);
  });
});
