import { describe, expect, it } from "vitest";
import { countedOver, olderWindow } from "../../supabase/functions/_shared/event-coverage";

describe("countedOver", () => {
  it("claims twelve months only when they were collected", () => {
    expect(countedOver("2026-12-25", "2026-12-29")).toBe("since 25 Dec 2026");
    expect(countedOver("2026-02-03", "2026-12-29")).toBe("since 3 Feb 2026");
    expect(countedOver("2025-12-29", "2026-12-29")).toBe("in 12 months");
    expect(countedOver("2025-11-01", "2026-12-29")).toBe("in 12 months");
  });
});

describe("olderWindow", () => {
  it("steps back from the oldest day held, with no gap, and stops once a year is in", () => {
    let oldest = "2026-12-25";
    let steps = 0;
    for (let w = olderWindow(oldest, "2026-12-29"); w; w = olderWindow(oldest, "2026-12-29")) {
      expect(w.to).toBe(oldest);
      expect(w.from < w.to).toBe(true);
      oldest = w.from;
      steps++;
    }
    expect(countedOver(oldest, "2026-12-29")).toBe("in 12 months");
    expect(steps).toBe(19);
  });
});
