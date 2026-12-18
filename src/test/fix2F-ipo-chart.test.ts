import { describe, expect, it } from "vitest";
import { gmpTickLabel } from "@/lib/ipo-chart";
import { cleanSectionLines } from "@/lib/ipo-sections";

const at = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

describe("gmpTickLabel", () => {
  it("labels a day tick as day and month in IST", () => {
    expect(gmpTickLabel(at("2026-10-21T06:00:00Z"), "day")).toBe("21 Oct");
  });
  it("labels a month or year boundary as a day too, never a bare number", () => {
    expect(gmpTickLabel(at("2026-11-01T06:00:00Z"), "month")).toBe("1 Nov");
    expect(gmpTickLabel(at("2027-01-01T06:00:00Z"), "year")).toBe("1 Jan");
  });
  it("hides intraday ticks on a multi-day chart", () => {
    expect(gmpTickLabel(at("2026-10-21T06:00:00Z"), "time", false)).toBe("");
  });
  it("shows the clock when the whole chart is a single day", () => {
    expect(gmpTickLabel(at("2026-10-21T06:00:00Z"), "time", true)).toBe("11:30");
  });
});

describe("cleanSectionLines: broken list items", () => {
  it("joins a line that stops mid-sentence with the lowercase line after it", () => {
    expect(cleanSectionLines([
      "Strong specialisation in vadannam and CNC machine cut",
      "bangles",
      "Experienced promoters.",
    ])).toEqual(["Strong specialisation in vadannam and CNC machine cut bangles", "Experienced promoters."]);
  });
  it("keeps separate items when the first ends with punctuation or the next is capitalised", () => {
    expect(cleanSectionLines(["First point.", "second fragment"])).toEqual(["First point.", "second fragment"]);
    expect(cleanSectionLines(["Wide network", "Low debt"])).toEqual(["Wide network", "Low debt"]);
  });
});
