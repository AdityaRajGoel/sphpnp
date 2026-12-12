import { describe, expect, it } from "vitest";
import { addDays, classifyPurpose, dedupeEvents, filterEvents, filtersToParams, groupByDay, parseFilters, weekDays, weekStart } from "@/lib/results-calendar";
import type { CalendarEvent } from "@/lib/market-data";

const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ event_key: "k", symbol: "AAA", company: "AAA Limited", event_date: "2026-12-08", purpose: "Financial Results", detail: null, source: "nse", ...o });

describe("classifyPurpose", () => {
  it("puts results first in mixed purposes", () => {
    expect(classifyPurpose("Financial Results/Dividend/Other business matters")).toEqual(["results", "dividend"]);
  });
  it.each([
    ["Bonus", "bonus"], ["Stock split", "split"], ["Buyback", "buyback"], ["Fund Raising", "fundraising"],
    ["Annual General Meeting", "agm"], ["Other business matters", "other"], ["Voluntary Delisting", "other"],
  ])("%s -> %s", (p, t) => expect(classifyPurpose(p)[0]).toBe(t));
});

describe("weeks", () => {
  it("starts on Monday, including from a Sunday", () => {
    expect(weekStart("2026-12-11")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekDays("2026-12-07")).toHaveLength(7);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("events", () => {
  it("folds a BSE row into its NSE twin but keeps BSE-only rows", () => {
    const rows = [ev({ company: "Crystal Crop Protection Limited" }), ev({ symbol: null, source: "bse", company: "Crystal Crop Protection Ltd" }), ev({ symbol: null, source: "bse", company: "Other Co Ltd" })];
    expect(dedupeEvents(rows).map((r) => r.company)).toEqual(["Crystal Crop Protection Limited", "Other Co Ltd"]);
  });
  it("filters by type, F&O and search, and groups by day", () => {
    const items = dedupeEvents([ev({ symbol: "UPL", company: "UPL Limited", purpose: "Fund Raising" }), ev({ symbol: "XYZ", company: "Xyz Limited", event_date: "2026-12-09" })]);
    const fo = new Set(["UPL"]);
    expect(filterEvents(items, { type: "fundraising", fo: false, q: "" }, fo)).toHaveLength(1);
    expect(filterEvents(items, { type: "all", fo: true, q: "" }, fo)).toHaveLength(1);
    expect(filterEvents(items, { type: "all", fo: false, q: "xyz" }, fo)).toHaveLength(1);
    expect([...groupByDay(items).keys()]).toEqual(["2026-12-08", "2026-12-09"]);
  });
});

describe("url params", () => {
  it("round-trips and ignores junk", () => {
    const f = parseFilters(new URLSearchParams("type=results&fo=1&q=tcs&day=2026-12-09"), "2026-12-11");
    expect(f).toEqual({ type: "results", fo: true, q: "tcs", day: "2026-12-09" });
    expect(filtersToParams(f, "2026-12-11").toString()).toBe("type=results&fo=1&q=tcs&day=2026-12-09");
    expect(parseFilters(new URLSearchParams("type=bad&day=2026-02-31"), "2026-12-11")).toMatchObject({ type: "all", day: "2026-12-11" });
  });
});
