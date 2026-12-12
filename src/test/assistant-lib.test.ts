import { describe, it, expect } from "vitest";
import { contextFromPath, followUps, historyForRequest, loadMessages, saveMessages, storageKey, suggestedQuestions, type AssistantMessage } from "@/lib/assistant";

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
    expect(storageKey({ key: "stock", symbol: "TCS" })).toBe("rf_assistant:stock:TCS");
  });
  it("suggests by context and language", () => {
    expect(suggestedQuestions({ key: "stock", symbol: "TCS" }, "en")[0]).toContain("TCS");
    expect(suggestedQuestions({ key: "ipo", symbol: null }, "hi")[0]).toContain("IPO");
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
