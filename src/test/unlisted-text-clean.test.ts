import { describe, expect, it } from "vitest";
import { capAtSentence, dropPromoSentences } from "../../supabase/functions/_shared/unlisted-text-clean";

describe("dropPromoSentences", () => {
  it("drops a directory's own app and price-page plugs, keeps the company facts", () => {
    const text = "PharmEasy runs an online pharmacy. For updated Pharmeasy unlisted share price, please consider downloading and installing our Android App. You can also check the live prices and historical prices of other unlisted shares. It was founded in 2015.";
    expect(dropPromoSentences(text)).toBe("PharmEasy runs an online pharmacy. It was founded in 2015.");
  });

  it("drops calls to contact, register or click", () => {
    expect(dropPromoSentences("Acme makes pumps. Click here to know more. Contact us on WhatsApp for the best price.")).toBe("Acme makes pumps.");
  });

  it("leaves ordinary text alone", () => {
    const t = "The company sells medicines and diagnostics across India. Its app has 10 crore downloads.";
    expect(dropPromoSentences(t)).toBe(t);
  });

  it("drops a directory FAQ (Ques./Ans.) and everything after it", () => {
    const t = "Lava makes phones with quality innovative products. Ques.Is Lava a listed company? Ans. No, Lava is not a listed company. Where can I buy unlisted stocks in India? Ans. Ques. What is the revenue of lava?";
    expect(dropPromoSentences(t)).toBe("Lava makes phones with quality innovative products.");
    expect(dropPromoSentences("Q. Is Acme listed? A. No.")).toBe("");
    expect(dropPromoSentences("FAQs Acme is unlisted.")).toBe("");
  });

  it("keeps a sentence that merely contains the letters q and a", () => {
    const t = "Quality and quantity matter at Acme. Answers come quickly.";
    expect(dropPromoSentences(t)).toBe(t);
  });
});

describe("capAtSentence", () => {
  it("cuts a long paragraph at its last full sentence, never mid-word", () => {
    const p = `${"A sentence about the business. ".repeat(60)}These capabilities enable PharmEasy to scale.`;
    const out = capAtSentence(p, 400);
    expect(out.length).toBeLessThanOrEqual(400);
    expect(out.endsWith(".")).toBe(true);
  });

  it("returns short paragraphs unchanged, and ends an unbroken one with an ellipsis at a word boundary", () => {
    expect(capAtSentence("Short.", 400)).toBe("Short.");
    const words = "word ".repeat(200).trim();
    const out = capAtSentence(words, 50);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/wor…$/);
  });
});
