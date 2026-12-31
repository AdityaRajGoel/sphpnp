import { describe, expect, it } from "vitest";
import { demergedOn, isDemerger } from "@/lib/demergers";

describe("demergers", () => {
  it("knows a demerger from preference shares given as a bonus", () => {
    expect(isDemerger("Demerger")).toBe(true);
    expect(isDemerger("Scheme Of Arrangement")).toBe(true);
    expect(isDemerger("Scheme Of Arrangement - Bonus Ncrps 4:1")).toBe(false);
    expect(isDemerger("Dividend - Rs 5 Per Share")).toBe(false);
    expect(isDemerger(null)).toBe(false);
  });
  it("takes the latest one that has happened", () => {
    const actions = [{ ex_date: "2025-01-10", description: "Demerger" }, { ex_date: "2026-10-08", description: "Demerger" }, { ex_date: "2027-01-20", description: "Demerger" }];
    expect(demergedOn(actions, "2026-12-30")).toBe("2026-10-08");
    expect(demergedOn([], "2026-12-30")).toBe("");
  });
});
