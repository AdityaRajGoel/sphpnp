import { describe, expect, it } from "vitest";
import { recentWeekdays } from "../../scripts/lib/weekdays.mjs";

const days = (now: string, count: number) => recentWeekdays(count, Date.parse(now)).map((d) => d.toISOString().slice(0, 10));

describe("recentWeekdays", () => {
  it("counts back from yesterday in India, not in UTC", () => {
    // 00:40 on Tuesday in India is still Monday evening in UTC.
    expect(days("2026-12-29T00:40:00+05:30", 4)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-28"]);
  });

  it("gives the same days for the rest of that Indian day", () => {
    expect(days("2026-12-29T18:00:00+05:30", 4)).toEqual(days("2026-12-29T00:40:00+05:30", 4));
  });

  it("steps over a weekend", () => {
    expect(days("2026-12-28T00:40:00+05:30", 2)).toEqual(["2026-12-24", "2026-12-25"]);
  });
});
