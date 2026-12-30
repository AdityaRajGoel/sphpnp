import { describe, expect, it } from "vitest";
import { parsePay, payDue } from "../../supabase/functions/_shared/sec-pay";

type Col = { id: string; start: string; end: string; dims?: [string, string][] };
const context = ({ id, start, end, dims = [] }: Col) => `<context id="${id}"><entity><identifier>1</identifier><segment>${dims.map(([a, m]) => `<xbrldi:explicitMember dimension="${a}">${m}</xbrldi:explicitMember>`).join("")}</segment></entity><period><startDate>${start}</startDate><endDate>${end}</endDate></period></context>`;
const fact = (tag: string, id: string, text: string | number) => `<ecd:${tag}\n contextRef="${id}"\n id="f">${text}</ecd:${tag}>`;
const Y25 = { start: "2025-01-01", end: "2025-12-31" }, PERSON = "ecd:IndividualAxis", POST = "ecd:ExecutiveCategoryAxis";
const paper = (cols: Col[], facts: string[]) => `<xbrl>${cols.map(context).join("")}${facts.join("")}</xbrl>`;

describe("the chief executive's pay", () => {
  it("reads one chief, named under the post, beside the shareholders' return", () => {
    const xml = paper([{ id: "y", ...Y25 }, { id: "p", ...Y25, dims: [[POST, "ecd:PeoMember"], [PERSON, "x:CookMember"]] }, { id: "n", ...Y25, dims: [[POST, "ecd:NonPeoNeoMember"], [PERSON, "x:Other"]] }, { id: "adj", ...Y25, dims: [["ecd:AdjToCompAxis", "x:A"]] }],
      [fact("PeoTotalCompAmt", "y", 74), fact("PeoActuallyPaidCompAmt", "y", 108), fact("PeoActuallyPaidCompAmt", "adj", 5), fact("PeoName", "p", "Mr.&#160;Cook"), fact("PeoName", "n", "Somebody Else"), fact("NonPeoNeoAvgTotalCompAmt", "y", 23), fact("TotalShareholderRtnAmt", "y", "233.88")]);
    expect(parsePay(xml)).toEqual([{ end: "2025-12-31", chiefs: [{ name: "Mr. Cook", total: 74, paid: 108 }], others: 23, holder: 233.88, peers: null }]);
  });

  it("leaves out earlier chiefs, whom the papers give a zero, and a repeat without a name", () => {
    const xml = paper([{ id: "y", ...Y25 }, { id: "a", ...Y25, dims: [[PERSON, "x:NewMember"]] }, { id: "b", ...Y25, dims: [[PERSON, "x:OldMember"]] }],
      [fact("PeoTotalCompAmt", "a", 17), fact("PeoActuallyPaidCompAmt", "a", 18), fact("PeoTotalCompAmt", "b", 0), fact("PeoActuallyPaidCompAmt", "b", 0), fact("PeoTotalCompAmt", "y", 17), fact("PeoName", "a", "New Chief")]);
    expect(parsePay(xml)?.[0].chiefs).toEqual([{ name: "New Chief", total: 17, paid: 18 }]);
  });

  it("keeps a chief who truly took nothing", () => {
    const xml = paper([{ id: "y", ...Y25 }], [fact("PeoTotalCompAmt", "y", 0), fact("PeoActuallyPaidCompAmt", "y", 0), fact("PeoName", "y", "Mr. Musk")]);
    expect(parsePay(xml)?.[0].chiefs).toEqual([{ name: "Mr. Musk", total: 0, paid: 0 }]);
  });

  it("takes two chiefs' names from their tags when the text names them together", () => {
    const xml = paper([{ id: "y", ...Y25 }, { id: "a", ...Y25, dims: [[PERSON, "orcl:ClaytonMMagouyrkMember"]] }, { id: "b", ...Y25, dims: [[PERSON, "orcl:SiciliaMember"]] }],
      [fact("PeoTotalCompAmt", "a", 6), fact("PeoTotalCompAmt", "b", 2), fact("PeoName", "y", "Messrs. Magouyrk and Sicilia")]);
    expect(parsePay(xml)?.[0].chiefs.map((c) => c.name)).toEqual(["Clayton M Magouyrk", null]);
  });

  it("accepts a shareholders' return dated from the start of the table, but no pay dated so", () => {
    const xml = paper([{ id: "y", ...Y25 }, { id: "five", start: "2021-01-01", end: "2025-12-31" }], [fact("PeoTotalCompAmt", "y", 9), fact("TotalShareholderRtnAmt", "five", 167.5), fact("NonPeoNeoAvgTotalCompAmt", "five", 1)]);
    expect(parsePay(xml)?.[0]).toMatchObject({ holder: 167.5, others: null });
  });

  it("is null for papers without the table", () => expect(parsePay("<xbrl></xbrl>")).toBeNull());

  it("asks for papers not read yet, once", () => {
    const filings = [{ form: "8-K", date: "2026-05-01", items: [], url: "e" }, { form: "DEF 14A", date: "2026-04-01", items: [], url: "new" }, { form: "DEF 14A", date: "2025-04-01", items: [], url: "old" }];
    expect(payDue([{ symbol: "A", cik: 1, filings, pay_from: "old" }, { symbol: "B", cik: 2, filings, pay_from: "new" }, { symbol: "C", cik: 3, filings: null, pay_from: null }])).toEqual([{ symbol: "A", cik: 1, papers: "new" }]);
  });
});
