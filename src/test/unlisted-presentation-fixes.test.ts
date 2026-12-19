import { describe, expect, it } from "vitest";
import { aboutBlocks, realSector } from "@/components/unlisted/unlisted-text";
import { formatTableCrore, shortFinancialYear } from "@/lib/unlisted-format";
import { dropPromoSentences } from "../../supabase/functions/_shared/unlisted-text-clean";

/* Formatting faults seen on the live unlisted pages on 19 Dec 2026 (boAt, PharmEasy, CSK, Zepto). */

describe("tables in ₹ crore", () => {
  it("shows bare numbers, one decimal, under a ₹ crore header", () => {
    expect(formatTableCrore(697.1)).toBe("697.1");
    expect(formatTableCrore(65.02)).toBe("65.0");
    expect(formatTableCrore(22624)).toBe("22,624.0");
    expect(formatTableCrore(-5243.4)).toBe("-5,243.4");
    expect(formatTableCrore(0)).toBe("0.0");
    expect(formatTableCrore(null)).toBe("–");
  });

  it("writes every year header the same way", () => {
    expect(shortFinancialYear("FY2026")).toBe("FY26");
    expect(shortFinancialYear("FY 2025")).toBe("FY25");
    expect(shortFinancialYear("FY26")).toBe("FY26");
    expect(shortFinancialYear("Mar 2026")).toBe("Mar 2026");
  });
});

describe("about text", () => {
  it("starts a new paragraph at each (i) (ii) (iii) point, even across source paragraphs", () => {
    const blocks = aboutBlocks(["(i) BoAt is an India-based company.", "(ii) BoAt was co-founded by Aman Gupta. (iii) It ranked first in wireless hearables."]);
    expect(blocks).toEqual([
      { kind: "text", text: "BoAt is an India-based company." },
      { kind: "text", text: "BoAt was co-founded by Aman Gupta." },
      { kind: "text", text: "It ranked first in wireless hearables." },
    ]);
  });

  it("turns an inline a) b) c) run into a list, with its lead-in and what follows as paragraphs", () => {
    const blocks = aboutBlocks(["Its notable products are mentioned below. a) Wireless earbuds b) Wireless headphones c) Smart watches g) Special editions: BoAt promotes its products through tie-ins."]);
    expect(blocks).toEqual([
      { kind: "text", text: "Its notable products are mentioned below." },
      { kind: "list", text: "", items: ["Wireless earbuds", "Wireless headphones", "Smart watches"] },
      { kind: "text", text: "Special editions: BoAt promotes its products through tie-ins." },
    ]);
  });

  it("leaves a single parenthesised letter alone", () => {
    expect(aboutBlocks(["The plant (a) unit of the group makes valves."])).toEqual([{ kind: "text", text: "The plant (a) unit of the group makes valves." }]);
  });

  it("puts back the space a source dropped after a full stop or colon", () => {
    const [b] = aboutBlocks(["The team plays in the IPL.Founded in 2008, it is based in Chennai. Experience:25 of 30 labs are accredited."]);
    expect(b.text).toBe("The team plays in the IPL. Founded in 2008, it is based in Chennai. Experience: 25 of 30 labs are accredited.");
  });

  it("puts back the space after a closing bracket and before a glued (iii) point", () => {
    const blocks = aboutBlocks(["Labs are NABL (National Board)accredited. It sells health products.(iii) Diagnostics tests are booked online."]);
    expect(blocks).toEqual([
      { kind: "text", text: "Labs are NABL (National Board) accredited. It sells health products." },
      { kind: "text", text: "Diagnostics tests are booked online." },
    ]);
  });

  it("keeps decimals, abbreviations and web addresses intact", () => {
    const [b] = aboutBlocks(["Revenue grew 2.5 times at U.S. plants; see ppfas.com for details."]);
    expect(b.text).toBe("Revenue grew 2.5 times at U.S. plants; see ppfas.com for details.");
  });

  it("splits a heading glued to its paragraph", () => {
    const blocks = aboutBlocks(["Valuation As of January 26, 2022, the company had 13.54 crore shares outstanding."]);
    expect(blocks[0]).toEqual({ kind: "heading", text: "Valuation" });
    expect(blocks[1].text).toBe("As of January 26, 2022, the company had 13.54 crore shares outstanding.");
  });

  it("does not split a company name that starts a sentence", () => {
    const blocks = aboutBlocks(["Chennai Super Kings Cricket Limited (CSK) is a sports company. Zepto operates a quick-commerce model."]);
    expect(blocks).toHaveLength(1);
  });
});

describe("dealer price talk in company text", () => {
  it("drops a stale directory price, which contradicts our estimate", () => {
    const out = dropPromoSentences("BoAt makes earphones. As of December 3, 2022, the current market price (CMP) for Boat's unlisted shares is Rs. 850 per share, resulting in a market capitalization of around Rs. 11,000 crores. It sells in India.");
    expect(out).toBe("BoAt makes earphones. It sells in India.");
  });
});

describe("sector", () => {
  it("hides placeholder sectors", () => {
    expect(realSector("General")).toBeNull();
    expect(realSector("Others")).toBeNull();
    expect(realSector("N/A")).toBeNull();
    expect(realSector("Financial Services")).toBe("Financial Services");
    expect(realSector(null)).toBeNull();
  });
});
