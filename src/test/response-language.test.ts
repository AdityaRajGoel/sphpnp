import { describe, it, expect } from "vitest";
import { parseLanguage, withLanguage } from "../../supabase/functions/_shared/response-language";

describe("response language", () => {
  it("accepts only hi, everything else is en", () => {
    expect(parseLanguage("hi")).toBe("hi");
    for (const v of ["en", "HI", "fr", "", null, undefined, 1, {}]) expect(parseLanguage(v)).toBe("en");
  });
  it("leaves English prompts untouched", () => {
    expect(withLanguage("SYS", "en")).toBe("SYS");
  });
  it("adds Hindi, Latin-numbers and research-only rules for hi", () => {
    const out = withLanguage("SYS", "hi");
    expect(out.startsWith("SYS")).toBe(true);
    expect(out).toMatch(/Devanagari/);
    expect(out).toMatch(/Latin script and digits/);
    expect(out).toMatch(/no buy, sell, hold/);
    expect(out).toMatch(/structured_data/);
  });
});
