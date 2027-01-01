import { describe, expect, it } from "vitest";
import type { Ipo } from "@/lib/ipo";
import { byBoard, byDemand, byManager, byMonth, firstDayExtremes, groupOf, listedInYear } from "@/lib/ipo-statistics";

const ipo = (slug: string, over: Partial<Ipo> = {}): Ipo => ({ slug, name: slug, board: "sme", status: "listed", listing_date: "2026-12-10", issue_size_crore: 100, subscription_total: 5, listing_day_close_gain_pct: 10, gain_since_issue_pct: -5, lead_managers: null, ...over }) as Ipo;

describe("IPO statistics", () => {
  it("takes twelve months of listings, so January is not empty", () => {
    const all = [ipo("new", { listing_date: "2026-12-30" }), ipo("old", { listing_date: "2026-01-01" }), ipo("soon", { listing_date: "2027-01-04" }), ipo("open", { status: "open" }), ipo("first", { listing_date: "2026-01-02" })];
    expect(listedInYear(all, "2027-01-01").map((i) => i.slug)).toEqual(["new", "first"]);
  });
  it("sums a group up by its middle, and leaves unknown prices out of the shares", () => {
    const g = groupOf("k", "K", [ipo("a"), ipo("b", { listing_day_close_gain_pct: 90, gain_since_issue_pct: 20 }), ipo("c", { listing_day_close_gain_pct: -5, gain_since_issue_pct: undefined, issue_size_crore: null })]);
    expect(g).toEqual({ key: "k", name: "K", count: 3, raisedCr: 200, firstDay: 10, above: (2 / 3) * 100, now: 7.5, aboveNow: 50 });
    expect(groupOf("k", "K", [ipo("x", { listing_day_close_gain_pct: null, gain_since_issue_pct: null })])).toMatchObject({ firstDay: null, above: null });
  });
  it("groups by month, newest first, and by board", () => {
    const all = [ipo("a"), ipo("b", { listing_date: "2026-11-02", board: "mainboard" })];
    expect(byMonth(all).map((g) => [g.name, g.count])).toEqual([["December 2026", 1], ["November 2026", 1]]);
    expect(byBoard(all).map((g) => g.name)).toEqual(["Main board", "SME"]);
  });
  it("groups by demand with each edge in the higher group", () => {
    const all = [1.9, 2, 10, 50, 900].map((n) => ipo(String(n), { subscription_total: n })).concat(ipo("unknown", { subscription_total: null }));
    expect(byDemand(all).map((g) => [g.name, g.count])).toEqual([["Under 2 times", 1], ["2 to 10 times", 1], ["10 to 50 times", 1], ["50 times or more", 2]]);
  });
  it("counts a manager once an issue under any spelling, and only with four issues", () => {
    const names = ["Example Capital Co.Ltd.", "Example Capital Company Limited", "Example Capital Ltd", "EXAMPLE CAPITAL"];
    const all = names.map((n, i) => ipo(String(i), { lead_managers: [n, n, "Small One"].slice(0, i === 0 ? 3 : 2) }));
    expect(byManager(all).map((g) => [g.name, g.count])).toEqual([["Example Capital Co. Ltd.", 4]]);
  });
  it("lists rises and falls apart", () => {
    const { up, down } = firstDayExtremes([ipo("a"), ipo("b", { listing_day_close_gain_pct: -20 }), ipo("c", { listing_day_close_gain_pct: 0 }), ipo("d", { listing_day_close_gain_pct: -30 })], 5);
    expect([up.map((i) => i.slug), down.map((i) => i.slug)]).toEqual([["a"], ["d", "b"]]);
  });
});
