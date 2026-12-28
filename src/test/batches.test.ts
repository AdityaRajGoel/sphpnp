import { describe, expect, it } from "vitest";
import { batches } from "../../scripts/lib/batches.mjs";

describe("batches", () => {
  it("keeps every address, none twice, in groups IndexNow accepts", () => {
    const urls = Array.from({ length: 13_986 }, (_, i) => `https://example.com/${i}`);
    const groups = batches(urls, 10_000);
    expect(groups.map((g) => g.length)).toEqual([10_000, 3_986]);
    expect(groups.flat()).toEqual(urls);
  });

  it("has nothing to send for an empty list", () => {
    expect(batches([], 10_000)).toEqual([]);
  });
});
