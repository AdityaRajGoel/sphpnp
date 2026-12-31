import { describe, expect, it } from "vitest";
import { soundFrom } from "../../supabase/functions/_shared/sound-months";
import { seriesFrom } from "@/lib/moves-together";
import { alignGrowth } from "@/lib/world-instruments";

describe("soundFrom", () => {
  it("starts after a month that jumps to another unit and back", () => {
    // 1306.T, March 2026: a tenth of the level on both sides.
    expect(soundFrom([240000, 258942, 23536, 250687, 262000])).toBe(3);
    expect(soundFrom([100000, 1042600, 111600, 115000])).toBe(2);
  });
  it("starts after the last of many flips between two units", () => {
    expect(soundFrom([100, 187, 101, 187, 102, 186, 101, 188, 104, 106, 108])).toBe(8);
  });
  it("starts after a step no share makes in a month", () => {
    expect(soundFrom([100000, 2016400, 2100000])).toBe(1);
    expect(soundFrom([100000, 3400, 3500])).toBe(1);
  });
  it("keeps moves that really happened", () => {
    expect(soundFrom([100, 1720, 533, 700])).toBe(0); // GameStop, January 2021
    expect(soundFrom([100, 26, 69, 90])).toBe(0); // a pipeline company, March 2020
    expect(soundFrom([100, 276, 91, 203, 180])).toBe(0); // XRP
    expect(soundFrom([100, 792, 500, 3174])).toBe(0); // Dogecoin
    expect(soundFrom([])).toBe(0);
  });
});

describe("readers of the stored series", () => {
  const faulty = { from: "2025-12", inr: [240000, 258942, 23536, 250687, 262000] };
  it("leave the faulty months out", () => {
    expect([...seriesFrom(faulty)]).toEqual([["2026-03", 250687], ["2026-04", 262000]]);
    expect(alignGrowth([{ name: "x", growth: faulty }]).map((r) => r.month)).toEqual(["2026-03", "2026-04"]);
  });
});
