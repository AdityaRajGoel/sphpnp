import { describe, expect, it } from "vitest";
import fixtureA from "./fixtures/unlisted/profile-a.json";
import fixtureB from "./fixtures/unlisted/profile-b.json";
import {
  dedupeParagraphs,
  mergeProfiles,
  OFF_LIMITS,
  parseNumber,
  parseProfileA,
  parseProfileB,
  profileFilter,
  safeWebsite,
  type Profile,
} from "../../supabase/functions/_shared/unlisted-profile";

const chunks = (...c: string[]) => c.map((x) => `<script>self.__next_f.push([1,${JSON.stringify(x)}])</script>`).join("\n");
const pageA = (d: unknown) => chunks(`5:["$","$L1",null,{"initialStockDetails":${JSON.stringify(d)},"other":1}]`);
/** As the directory ships it: the description is its own text row, "1a:T<UTF-8 byte length in hex>,<text>", with the next row straight after it. */
const pageB = (stock: Record<string, unknown>, description: string) =>
  chunks(`b:["$","$L19",null,{"stock":${JSON.stringify({ ...stock, description: "$1a" })}}]\n1a:T${new TextEncoder().encode(description).length.toString(16)},${description}c:["$","div",null,{"className":"min-h-screen"}]`);

/* eslint-disable @typescript-eslint/no-explicit-any -- fixture edits reach into untyped JSON */
const withA = (patch: (d: Record<string, any>) => void) => {
  const d = structuredClone(fixtureA) as Record<string, any>;
  patch(d);
  return pageA(d);
};
/* eslint-enable @typescript-eslint/no-explicit-any */

describe("parseNumber", () => {
  it("reads rupee and crore figures", () => {
    expect(parseNumber("₹9,485.63 Cr")).toBe(9485.63);
    expect(parseNumber("₹21.50")).toBe(21.5);
    expect(parseNumber("72.05")).toBe(72.05);
    expect(parseNumber(3)).toBe(3);
  });
  it("returns null for blanks and placeholders", () => {
    expect(parseNumber("-")).toBeNull();
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("n/a")).toBeNull();
    expect(parseNumber(null)).toBeNull();
  });
});

describe("parseProfileA", () => {
  const parsed = parseProfileA(pageA(fixtureA))!;
  const p = parsed.profile;

  it("reads the name, ISIN and rank", () => {
    expect(parsed.name).toBe(fixtureA.company.displayName);
    expect(parsed.isin).toBe("INE852S01026");
    expect(p.rank).toBe(1);
  });
  it("reads facts", () => {
    expect(p.facts.book_value).toBe(21.5);
    expect(p.facts.shares_outstanding).toBe(379425004);
    expect(p.facts.sector).toBe("Sports");
    expect(p.facts.face_value).toBe(0.1);
    expect(p.facts.debt_to_equity).toBe(0);
  });
  it("reads reported valuation with its date, and parses crore figures", () => {
    expect(p.valuation).toMatchObject({ market_cap_cr: 9485.63, pe: 72.05, pb: 11.63, eps: 3.47, sales_cr: 697.1, pat_cr: 113.8, as_of: "2026-12-15" });
  });
  it("dedupes the overlapping description, overview and why-invest text", () => {
    expect(p.summary.length).toBeGreaterThanOrEqual(2);
    expect(p.summary.join(" ").match(/winning the trophy 5 times/g)).toHaveLength(1);
    expect(p.summary.some((s) => /central rights, sponsorship/.test(s))).toBe(true);
  });
  it("keeps strengths, weaknesses and shareholding, and skips placeholder people", () => {
    expect(p.strengths.length).toBeGreaterThan(0);
    expect(p.weaknesses.length).toBeGreaterThan(0);
    expect(p.board[0]).toEqual({ name: "Sri R. Srinivasan", role: "Chairman" });
    expect(p.management).toEqual([]);
    expect(p.shareholding[0]).toEqual({ holder: "EWS Finance & Investments Private Ltd", pct: 47.08 });
  });
  it("builds statement tables without growth or percentage rows, with numeric values", () => {
    const s = p.statements!;
    expect(s.years).toEqual(["FY26", "FY25", "FY24"]);
    expect(s.profit_loss.map((r) => r.title)).toContain("PAT");
    expect(s.profit_loss.some((r) => /growth|%/i.test(r.title))).toBe(false);
    expect(s.profit_loss[0].values).toEqual([697.1, 673.8, 695.5]);
    const borrowings = s.balance_sheet.filter((r) => /borrowings/i.test(r.title));
    expect(new Set(borrowings.map((r) => r.title)).size).toBe(borrowings.length);
  });
  it("drops rows whose values are all empty", () => {
    const html = withA((d) => d.profitAndLossTable.data.push({ title: "Blank", values: ["-", "", "-"] }));
    expect(parseProfileA(html)!.profile.statements!.profit_loss.some((r) => r.title === "Blank")).toBe(false);
  });
  it("never carries the sources' names, prices, units or availability wording", () => {
    const html = withA((d) => {
      d.company.description = "A sports franchise. Buy it on InCred Money today. Shares available now.";
      d.company.overview = "Run from Chennai.";
      d.company.whyInvest = "";
      d.strengths = ["Backed by Unlisted Bazar research", "Loyal fans"];
    });
    const out = parseProfileA(html)!.profile;
    expect(JSON.stringify(out)).not.toMatch(OFF_LIMITS);
    expect(out.strengths).toEqual(["Loyal fans"]);
    expect(out.summary[0]).toBe("A sports franchise.");
    expect(JSON.stringify(out)).not.toMatch(/logoUrl|minUnits|"price"/);
  });
  it("treats zero ratios as absent", () => {
    const html = withA((d) => (d.distribution = { marketCap: "0", priceToEarningsRatio: "0", priceToBookRatio: "0" }));
    expect(parseProfileA(html)!.profile.valuation).toBeNull();
  });
  it("returns null for a page without the data", () => {
    expect(parseProfileA(chunks('1:["$","div",null,{}]'))).toBeNull();
    expect(parseProfileA("<html></html>")).toBeNull();
  });
});

describe("parseProfileB", () => {
  const desc = "Overview of Chennai Super Kings\nA franchise in the Indian Premier League. Shares available at the desk.\nIt plays at Chepauk.";
  const stock = { ...fixtureB.stock, website: "https://example.com/about", industry: "Sports", sector: "Unknown", founded_year: 2008, employees: 120 };
  const parsed = parseProfileB(pageB(stock, desc))!;

  it("reads facts and ignores prices", () => {
    const f = parsed.profile.facts;
    expect(parsed.profile.rank).toBe(2);
    expect(f).toMatchObject({ isin: "INE852S01026", cin: "U74900TN2014PLC098517", drhp_status: "Not Filed", industry: "Sports", founded_year: 2008, employees: 120, roe: 20.65, debt_to_equity: 0.01, face_value: 10, book_value: 18.93 });
    expect(f.sector).toBeNull();
    expect(parsed.profile.valuation).toBeNull();
    expect(JSON.stringify(parsed.profile)).not.toMatch(/260|1000|min_quantity|current_price/);
  });
  it("resolves the description reference and scrubs availability", () => {
    expect(parsed.profile.summary.join(" ")).toContain("Chepauk");
    expect(JSON.stringify(parsed.profile)).not.toMatch(OFF_LIMITS);
  });
  it("ends the description at its stated length, not at the next line break (82 summaries ran on into page data)", () => {
    const text = "PharmEasy is an online pharmacy. ... Read more";
    const out = parseProfileB(pageB(stock, text))!.profile.summary.join(" ");
    expect(out).toContain("PharmEasy is an online pharmacy.");
    expect(out).not.toMatch(/\["\$"|min-h-screen|className/);
  });

  it("skips the description when the reference cannot be resolved", () => {
    const html = chunks(`b:["$","$L19",null,{"stock":${JSON.stringify({ ...stock, description: "$zz" })}}]`);
    expect(parseProfileB(html)!.profile.summary).toEqual([]);
  });
  it("drops a heading line even when it runs past 60 characters", () => {
    const withHeading = "Overview of Chennai Super Kings and CSK Unlisted Share Price\nIt plays at Chepauk.";
    const summary = parseProfileB(pageB(stock, withHeading))!.profile.summary;
    expect(summary).toEqual(["It plays at Chepauk."]);
  });
  it("returns null without a stock record", () => {
    expect(parseProfileB(chunks('b:["$","div",null,{"stock":{"id":1}}]'))).toBeNull();
  });
});

describe("safeWebsite", () => {
  it("accepts http(s) only", () => {
    expect(safeWebsite("https://example.com")).toBe("https://example.com/");
    expect(safeWebsite("http://example.com/x")).toBe("http://example.com/x");
    expect(safeWebsite("javascript:alert(1)")).toBeNull();
    expect(safeWebsite("data:text/html,x")).toBeNull();
    expect(safeWebsite("example.com")).toBeNull();
    expect(safeWebsite("")).toBeNull();
  });
  it("rejects a link to either source", () => {
    expect(safeWebsite("https://www.incredunlisted.com/CSK01")).toBeNull();
  });
});

describe("dedupeParagraphs", () => {
  it("drops a paragraph contained in an earlier one and keeps only new text of a partial repeat", () => {
    const a = "Chennai Super Kings is a cricket franchise based in Chennai.";
    expect(dedupeParagraphs([a, a.toUpperCase()])).toEqual([a]);
    const out = dedupeParagraphs([a, `${a} It also runs academies for young players across Tamil Nadu.`]);
    expect(out[1]).toBe("It also runs academies for young players across Tamil Nadu.");
  });
});

describe("mergeProfiles", () => {
  const a = parseProfileA(pageA(fixtureA))!.profile;
  const b = parseProfileB(pageB({ ...fixtureB.stock, website: "https://example.com", industry: "Sports" }, "Overview\nA franchise team."))!.profile;

  it("lets rank 1 win on conflict and rank 2 fill gaps, whatever the input order", () => {
    for (const input of [[a, b], [b, a]]) {
      const m = mergeProfiles(input);
      expect(m.facts.book_value).toBe(21.5);
      expect(m.facts.face_value).toBe(0.1);
      expect(m.facts.sector).toBe("Sports");
      expect(m.facts.cin).toBe("U74900TN2014PLC098517");
      expect(m.facts.website).toBe("https://example.com/");
      expect(m.facts.drhp_status).toBe("Not Filed");
      expect(m.valuation?.pe).toBe(72.05);
      expect(m.strengths).toEqual(a.strengths);
    }
  });
  it("works with one profile and with none", () => {
    expect(mergeProfiles([b]).facts.cin).toBe("U74900TN2014PLC098517");
    const empty = mergeProfiles([]);
    expect(empty.summary).toEqual([]);
    expect(empty.valuation).toBeNull();
    expect(empty.statements).toBeNull();
  });
  it("tolerates stored rows missing newer fields", () => {
    const m = mergeProfiles([{ rank: 2, facts: { cin: "X" } } as unknown as Profile]);
    expect(m.facts.cin).toBe("X");
    expect(m.board).toEqual([]);
  });
});

describe("profileFilter", () => {
  it("builds the filter from a valid slug and ISIN", () => {
    expect(profileFilter("chennai-super-kings", "INE852S01026")).toBe("name_key.eq.chennai-super-kings,isin.eq.INE852S01026");
    expect(profileFilter("csk")).toBe("name_key.eq.csk");
  });
  it("drops an invalid ISIN and rejects an invalid slug", () => {
    expect(profileFilter("csk", "bad),x.eq.1")).toBe("name_key.eq.csk");
    expect(profileFilter("csk,or.(a.eq.1)")).toBeNull();
    expect(profileFilter("")).toBeNull();
    expect(profileFilter("Has Caps")).toBeNull();
  });
});
