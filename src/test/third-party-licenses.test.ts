import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALLOWED, productionPackages, renderNotice } from "../../scripts/lib/third-party-licenses.mjs";

describe("third-party licences", () => {
  const pkgs = productionPackages();

  it("ships no copyleft or unknown-licence package", () => {
    const bad = pkgs.filter((p) => !ALLOWED.has(p.license)).map((p) => `${p.name} ${p.license}`);
    expect(bad).toEqual([]);
  });

  it("THIRD_PARTY_LICENSES.md matches package-lock.json (run npm run licenses)", () => {
    expect(readFileSync("THIRD_PARTY_LICENSES.md", "utf8")).toBe(renderNotice(pkgs));
  });
});
