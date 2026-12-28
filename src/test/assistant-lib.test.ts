import { describe, it, expect } from "vitest";
import { contextFromPath, followUps, historyForRequest, loadMessages, saveMessages, siteLinks, storageKey, suggestedQuestions, type AssistantMessage } from "@/lib/assistant";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("assistant lib", () => {
  it("derives context from the path", () => {
    expect(contextFromPath("/stock/tcs")).toEqual({ key: "stock", symbol: "TCS" });
    expect(contextFromPath("/ipo/acme").key).toBe("ipo");
    expect(contextFromPath("/").key).toBe("home");
    expect(contextFromPath("/about").key).toBe("general");
    expect(["/mutual-funds/hdfc-flexi-cap-fund", "/etfs", "/bonds/gold", "/global-markets/us/apple", "/indices/nifty-50"].map((p) => contextFromPath(p).key)).toEqual(["funds", "funds", "bonds", "global", "markets"]);
    expect(storageKey({ key: "stock", symbol: "TCS" })).toBe("rf_assistant:stock:TCS");
  });
  it("suggests by context and language", () => {
    expect(suggestedQuestions({ key: "stock", symbol: "TCS" }, "en")[0]).toContain("TCS");
    expect(suggestedQuestions({ key: "ipo", symbol: null }, "hi")[0]).toContain("IPO");
  });
  it("has four questions for every kind of page in both languages", () => {
    for (const key of ["stock", "ipo", "economy", "markets", "funds", "bonds", "global", "home", "general"] as const)
      for (const language of ["en", "hi"] as const) expect(new Set(suggestedQuestions({ key, symbol: "TCS" }, language)).size).toBe(4);
  });
  it("follows up on what was asked, not on letters inside another word", () => {
    const next = (q: string) => followUps(q, { key: "home", symbol: null }, "en")[0];
    expect(next("How have flexi cap funds done?")).toContain("category");
    expect(next("What is the yield on a state bond?")).toContain("yield");
    expect(next("Which corporate results are strong?")).not.toContain("repo");
  });
  it("follows up on the thing whose page was found, whatever the question called it", () => {
    const home = { key: "home", symbol: null } as const;
    expect(followUps("How has Parag Parikh Flexi Cap done?", home, "en", [{ title: "Parag Parikh Flexi Cap Fund", path: "/mutual-funds/parag-parikh-flexi-cap-fund" }])[0]).toContain("expense ratio");
    expect(followUps("how is sbi doing", home, "en", [{ title: "State Bank of India", path: "/stock/SBIN" }])[0]).toContain("SBIN");
    expect(followUps("Gold price today", home, "en", [{ title: "Gold", path: "/global-markets/commodities/gold" }])).not.toContain("Gold price today");
  });
  it("keeps only links to pages of this site", () => {
    expect(siteLinks([{ title: "TCS", path: "/stock/TCS" }, { title: "x", path: "https://evil.example" }, { title: "x", path: "//evil.example" }, { title: "x", path: "/\\evil.example" }, { path: "/ipo" }, null])).toEqual([{ title: "TCS", path: "/stock/TCS" }]);
    expect(siteLinks(undefined)).toEqual([]);
  });
  it("gives two or three follow-ups", () => {
    for (const q of ["what is gmp", "FII flows", "repo rate", "LTCG tax", "hello"]) {
      const f = followUps(q, { key: "home", symbol: null }, "en");
      expect(f.length).toBeGreaterThanOrEqual(2);
      expect(f.length).toBeLessThanOrEqual(3);
    }
    expect(followUps("hello", { key: "stock", symbol: "TCS" }, "en")[0]).toContain("TCS");
  });
  it("sends only the newest good turns", () => {
    const msgs: AssistantMessage[] = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? "ai" : "user", text: `m${i}` }));
    msgs.push({ role: "ai", text: "bad", failed: true });
    const h = historyForRequest(msgs);
    expect(h).toHaveLength(8);
    expect(h[7].text).toBe("m11");
  });
  it("persists without failed turns and clears when empty", () => {
    const s = mem();
    saveMessages("k", [{ role: "user", text: "a" }, { role: "ai", text: "x", failed: true }], s);
    expect(loadMessages("k", s)).toEqual([{ role: "user", text: "a" }]);
    saveMessages("k", [], s);
    expect(loadMessages("k", s)).toEqual([]);
    s.setItem("k", "{not json");
    expect(loadMessages("k", s)).toEqual([]);
  });
});
