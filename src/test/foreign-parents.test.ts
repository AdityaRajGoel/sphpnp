import { describe, expect, it } from "vitest";
import { FOREIGN_PARENTS } from "@/data/foreign-parents";
import { foreignParentOf, listedInIndia } from "@/lib/foreign-parents";

describe("the reviewed list of foreign parents", () => {
  it("finds a company from either side", () => {
    expect(foreignParentOf("basf")?.foreign[0]).toBe("BAS.DE");
    expect(listedInIndia("CMI").map((p) => p.symbol)).toEqual(["CUMMINSIND"]);
    expect(listedInIndia("SIE.DE").map((p) => p.symbol)).toEqual(["SIEMENS"]);
  });
  it("answers nothing for a company that is not on it", () => {
    expect(foreignParentOf("TCS")).toBeNull();
    expect(listedInIndia("AAPL")).toEqual([]);
  });
  it("leaves out a company's own foreign listing and a namesake", () => {
    expect(foreignParentOf("ICICILIFE")).toBeNull();
    expect(foreignParentOf("THYROCARE")).toBeNull();
    expect(listedInIndia("IBN")).toEqual([]);
    expect(listedInIndia("APG")).toEqual([]);
  });
  it("lists each Indian company once, with the name it filed", () => {
    expect(new Set(FOREIGN_PARENTS.map((p) => p.symbol)).size).toBe(FOREIGN_PARENTS.length);
    for (const p of FOREIGN_PARENTS) {
      expect(p.filedAs, p.symbol).toBeTruthy();
      expect(p.href, p.symbol).toMatch(/^\/global-markets\/[a-z-]+\/[a-z0-9-]+$/);
    }
  });
});
