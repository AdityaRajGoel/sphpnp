import { describe, expect, it } from "vitest";
import type { Ipo } from "@/lib/ipo";
import { compareWithBoard, managerKey, managerRecords, median } from "@/lib/ipo-compare";

const ipo = (n: number, over: Partial<Ipo> = {}): Ipo => ({
  slug: `ipo-${n}`, name: `IPO ${n}`, board: "mainboard", status: "listed", open_date: `2026-05-${String(n).padStart(2, "0")}`, listing_date: `2026-06-${String(n).padStart(2, "0")}`,
  issue_size_crore: n * 100, subscription_total: n, subscription_qib: null, subscription_retail: null, promoter_holding_post: null, fresh_issue_crore: null, ofs_crore: null,
  listing_day_close_gain_pct: n, gain_since_issue_pct: -n, lead_managers: ["Alpha Capital Co.Ltd."], ...over,
} as Ipo);

describe("an issue against its board", () => {
  it("finds the middle of odd and even lists", () => {
    expect([median([3, 1, 2]), median([4, 1, 3, 2]), median([])]).toEqual([2, 2.5, null]);
  });
  it("sets an issue against earlier issues on the same board only", () => {
    const own = ipo(10);
    const later = ipo(20, { issue_size_crore: 99_999 });
    const sme = ipo(5, { slug: "sme", board: "sme", issue_size_crore: 1 });
    const c = compareWithBoard(own, [own, later, sme, ...[1, 2, 3, 4, 5].map((n) => ipo(n))]);
    expect(c?.peers).toBe(5);
    expect(c?.rows.find((r) => r.label === "Issue size")).toMatchObject({ own: 1000, middle: 300, low: 100, high: 500, known: 5 });
  });
  it("shows nothing when too few earlier issues are known", () => {
    expect(compareWithBoard(ipo(10), [1, 2, 3].map((n) => ipo(n)))).toBeNull();
  });
  it("counts an issue with no offer for sale as none sold by holders, and an unknown split as unknown", () => {
    const split = [1, 2, 3, 4, 5].map((n) => ipo(n, { fresh_issue_crore: 50, ofs_crore: 50 }));
    expect(compareWithBoard(ipo(10, { fresh_issue_crore: 100 }), split)?.rows.find((r) => r.label === "Sold by existing holders")).toMatchObject({ own: 0, middle: 50 });
    expect(compareWithBoard(ipo(10), split)?.rows.some((r) => r.label === "Sold by existing holders")).toBe(false);
  });
});

describe("lead managers' other issues", () => {
  it("reads one manager's spellings as one", () => {
    expect(managerKey("Kotak Mahindra Capital Co.Ltd.")).toBe(managerKey("Kotak Mahindra Capital Company Limited"));
    expect(managerKey("Hem Securities Ltd.")).not.toBe(managerKey("Hem Finlease Ltd."));
  });
  it("lists the other listed issues, latest first, and leaves out a manager with none", () => {
    const own = ipo(10, { lead_managers: ["Alpha Capital Company Limited", "Beta Advisors Pvt.Ltd."] });
    const open = ipo(12, { status: "open" });
    const records = managerRecords(own, [own, open, ipo(1), ipo(3), ipo(2)]);
    expect(records.map((r) => [r.name, r.issues.map((i) => i.slug)])).toEqual([["Alpha Capital Company Limited", ["ipo-3", "ipo-2", "ipo-1"]]]);
  });
  it("has nothing to say before managers are named", () => {
    expect(managerRecords(ipo(1, { lead_managers: null }), [ipo(2)])).toEqual([]);
  });
});
