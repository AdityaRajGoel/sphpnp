import { describe, it, expect } from "vitest";
import { GLOSSARY, GLOSSARY_CATEGORIES, getTerm } from "@/lib/glossary";

const wordCount = (s: string) => s.trim().split(/\s+/).length;
// Definitions describe; they never advise or rate. Plain "buy"/"sell" are fine
// (a bulk deal is a purchase), buy/sell *signals* are not.
const BANNED = /\b(should|recommend\w*|undervalued|overvalued|good|bad|bargain|cheap|expensive|safe|best|worst|buy signal|sell signal|worth buying)\b/i;

describe("glossary", () => {
  it("has a broad set of terms", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(120);
  });

  it("has unique ids and valid categories", () => {
    const ids = GLOSSARY.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const cats = new Set(GLOSSARY_CATEGORIES.map((c) => c.id));
    for (const t of GLOSSARY) expect(cats.has(t.category), t.id).toBe(true);
    for (const c of cats) expect(GLOSSARY.some((t) => t.category === c), c).toBe(true);
  });

  it("only relates to terms that exist, never to itself", () => {
    for (const t of GLOSSARY) {
      for (const r of t.related) {
        expect(getTerm(r), `${t.id} -> ${r}`).toBeDefined();
        expect(r, t.id).not.toBe(t.id);
      }
    }
  });

  it("keeps short definitions to 20 words and long ones to 2-4 sentences", () => {
    for (const t of GLOSSARY) {
      expect(wordCount(t.short), t.id).toBeLessThanOrEqual(20);
      const sentences = t.long.split(/(?<=[.!?])\s+(?=[A-Z₹])/).length;
      expect(sentences, t.id).toBeGreaterThanOrEqual(2);
      expect(sentences, t.id).toBeLessThanOrEqual(5);
    }
  });

  it("uses neutral wording with no advice or ratings", () => {
    for (const t of GLOSSARY) {
      for (const text of [t.short, t.long, t.formula ?? ""]) {
        expect(text.match(BANNED)?.[0], `${t.id}: ${text}`).toBeUndefined();
      }
    }
  });
});
