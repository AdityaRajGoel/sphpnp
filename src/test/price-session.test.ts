import { describe, it, expect } from "vitest";
import { changeWhen, closedSession, priceSession } from "@/lib/price-session";

const ist = (local: string) => `${local}:00+05:30`;

describe("which session a price belongs to", () => {
  it("is the day itself once the market has opened", () => {
    expect(priceSession(ist("2026-12-24T11:00"))).toBe("2026-12-24");
    expect(closedSession(ist("2026-12-24T11:00"))).toBeNull();
    expect(changeWhen(ist("2026-12-24T11:00"), new Date(ist("2026-12-24T11:05")))).toBe("today");
  });

  it("is the last session on a holiday, a weekend, or before the open", () => {
    // Christmas Day 2026: the stock page called Thursday's move "today".
    expect(changeWhen(ist("2026-12-25T11:47"), new Date(ist("2026-12-25T11:50")))).toBe("on 24 Dec");
    expect(closedSession(ist("2026-12-25T11:47"))).toBe("2026-12-24");
    expect(changeWhen(ist("2026-12-27T10:00"), new Date(ist("2026-12-27T10:00")))).toBe("on 24 Dec");
    expect(changeWhen(ist("2026-12-28T08:30"), new Date(ist("2026-12-28T08:30")))).toBe("on 24 Dec");
  });

  it("names the day when a page is read the day after its price", () => {
    expect(changeWhen(ist("2026-12-23T16:00"), new Date(ist("2026-12-24T07:00")))).toBe("on 23 Dec");
  });

  it("says today when the time is unknown", () => {
    expect(changeWhen(null)).toBe("today");
  });
});
