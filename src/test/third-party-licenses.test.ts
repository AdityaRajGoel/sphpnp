import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isAcceptedLicense, productionPackages, renderNotice } from "../../scripts/lib/third-party-licenses.mjs";

describe("third-party licences", () => {
  const pkgs = productionPackages();

  it("ships no copyleft or unknown-licence package", () => {
    const bad = pkgs.filter((p) => !isAcceptedLicense(p.name, p.license)).map((p) => `${p.name} ${p.license}`);
    expect(bad).toEqual([]);
  });

  it("accepts a reviewed exception only for its own package and licence text", () => {
    const gsapLicense = "Standard 'no charge' license: https://gsap.com/standard-license.";
    expect(isAcceptedLicense("gsap", gsapLicense)).toBe(true);
    expect(isAcceptedLicense("some-other-package", gsapLicense)).toBe(false);
    expect(isAcceptedLicense("gsap", "GPL-3.0")).toBe(false);
  });

  it("THIRD_PARTY_LICENSES.md matches package-lock.json (run npm run licenses)", () => {
    expect(readFileSync("THIRD_PARTY_LICENSES.md", "utf8")).toBe(renderNotice(pkgs));
  });
});
