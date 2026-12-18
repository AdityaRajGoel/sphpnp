import { describe, expect, it } from "vitest";
import { decodeFlight, parseCompanyPage } from "../../supabase/functions/_shared/unlisted-company";

/** A company page as the dealer's Next.js app ships it: escaped JSON chunks in self.__next_f.push. */
function page(...chunks: string[]): string {
  return chunks.map((c) => `<script>self.__next_f.push([1,${JSON.stringify(c)}])</script>`).join("\n");
}

const FLIGHT = [
  `1:["$","div",null,{"className":"pchartwrap","children":["$","$L14",null,{"series":[["2025-12-01",200],["2026-06-01",312],["2026-12-18",244]],"events":[]}]}]`,
  `2:["$","div",null,{"className":"f f-span2","children":[["$","div",null,{"className":"l","children":"ISIN"}],["$","$L17",null,{"value":"INE852S01026","className":"v num mono"}]]}]`,
  `3:["$","$L16",null,{"meta":{"breakdown":{"base":{"shares":379425004},"computed":379425004,"effective":379425004}}}]`,
  `4:["$","h2",null,{"children":"About the company"}]`,
  `5:["$","$L15",null,{"html":"<p>Chennai Super Kings (CSK), founded in 2008, plays in the <b>IPL</b>.</p><p>Buy CSK shares on UnlistedZone, available now.</p><p>Second &amp; last paragraph.</p><script>x</script>"}]`,
  `5:["$","$L18",null,{"rows":[{"financial_year":2026,"value_in_rupees":"lk","revenue":69714,"ebitda":16691,"pat":11379,"eps":3,"share_capital":379.4,"reserves":77290,"borrowings":16,"return_on_equity":14.65,"return_on_capital_employed":22},{"financial_year":2025,"value_in_rupees":"lk","revenue":67650,"pat":5265,"eps":1.39,"share_capital":379.4,"reserves":69000}],"quarterlyRows":[]}]`,
  `6:["$","$L19",null,{"equity":{"2025":[{"category":"Old","holding_per":100}],"2026":[{"category":"Trustees, India Cements Shareholders Trust","holding_per":30.06},{"category":"Other","holding_per":69.94}]}}]`,
];

describe("decodeFlight", () => {
  it("joins and unescapes every flight chunk", () => {
    expect(decodeFlight(page('a"b', "c"))).toBe('a"bc');
  });
});

describe("parseCompanyPage", () => {
  const d = parseCompanyPage(page(...FLIGHT));

  it("reads the price history, oldest first", () => {
    expect(d.price_series).toEqual([["2025-12-01", 200], ["2026-06-01", 312], ["2026-12-18", 244]]);
  });

  it("reads identifiers and the share count", () => {
    expect(d.isin).toBe("INE852S01026");
    expect(d.shares_outstanding).toBe(379425004);
  });

  it("reads no about text when the page has no 'About the company' heading", () => {
    expect(parseCompanyPage(page('9:["$","$L15",null,{"html":"<p>Footer text</p>"}]')).about).toEqual([]);
  });

  it("turns the about HTML into plain paragraphs, dropping markup, scripts and any line naming the service or availability", () => {
    expect(d.about).toEqual(["Chennai Super Kings (CSK), founded in 2008, plays in the IPL.", "Second & last paragraph."]);
  });

  it("follows the about text when the page sends it as a reference to a separate text row", () => {
    // Next.js ships long HTML as its own row, "16:T<byte length>,<html>", and the prop holds "$16".
    const html = "<p>Zepto runs 10-minute grocery delivery in Indian cities — dark stores, ₹ prices.</p><p>Founded in 2021.</p>";
    const bytes = new TextEncoder().encode(html).length.toString(16);
    const d2 = parseCompanyPage(page(
      `4:["$","h2",null,{"children":"About the company"}]`,
      `5:["$","$L15",null,{"html":"$16"}]`,
      `16:T${bytes},${html}17:["$","div",null,{}]`,
    ));
    expect(d2.about).toEqual(["Zepto runs 10-minute grocery delivery in Indian cities — dark stores, ₹ prices.", "Founded in 2021."]);
  });

  it("drops a reference it cannot follow rather than showing it", () => {
    expect(parseCompanyPage(page(`4:["$","h2",null,{"children":"About the company"}]`, `5:["$","$L15",null,{"html":"$2f"}]`)).about).toEqual([]);
  });

  it("keeps annual financials in rupees crore, newest first", () => {
    expect(d.financials[0]).toEqual({
      year: 2026, revenue: 697.14, ebitda: 166.91, pat: 113.79, eps: 3, net_worth: 776.69, borrowings: 0.16, roe: 14.65, roce: 22,
    });
    expect(d.financials[1].ebitda).toBeNull();
  });

  it("keeps only the latest year's shareholding", () => {
    expect(d.shareholding).toEqual({ year: 2026, holders: [{ name: "Trustees, India Cements Shareholders Trust", pct: 30.06 }, { name: "Other", pct: 69.94 }] });
  });

  it("returns empty fields for a page without the data, not an error", () => {
    expect(parseCompanyPage("<html></html>")).toEqual({ about: [], isin: null, shares_outstanding: null, price_series: [], financials: [], shareholding: null });
  });
});
