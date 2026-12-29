import { describe, expect, it } from "vitest";
import { isTurnedAway } from "../../supabase/functions/_shared/sec-filings";
import { REMAINDER, reportFiles, salesDue, salesSplit, unreadNames } from "../../supabase/functions/_shared/sec-sales";

type Fact = { value: number; from?: string; to?: string; dims?: Record<string, string>; tag?: string; decimals?: string };
const PRODUCT = "srt:ProductOrServiceAxis", REGION = "srt:StatementGeographicalAxis", SEGMENT = "us-gaap:StatementBusinessSegmentsAxis", CONSOLIDATION = "srt:ConsolidationItemsAxis";
const REVENUE = "RevenueFromContractWithCustomerExcludingAssessedTax";
const YEAR = { from: "2025-01-01", to: "2025-12-31" }, BEFORE = { from: "2024-01-01", to: "2024-12-31" };

/** A report's tagged data, as the SEC publishes it: numbered contexts, then the figures that point at them. */
function report(facts: Fact[]): string {
  const contexts = facts.map(({ dims = {}, from = YEAR.from, to = YEAR.to }, i) => `
    <context id="c-${i}"><entity><identifier scheme="http://www.sec.gov/CIK">1</identifier>${Object.keys(dims).length ? `<segment>${Object.entries(dims).map(([axis, member]) => `<xbrldi:explicitMember dimension="${axis}">${member}</xbrldi:explicitMember>`).join("")}</segment>` : ""}</entity>
    <period><startDate>${from}</startDate><endDate>${to}</endDate></period></context>`);
  const values = facts.map(({ value, tag = REVENUE, decimals = "-6" }, i) => `<us-gaap:${tag} contextRef="c-${i}" decimals="${decimals}" id="f-${i}" unitRef="usd">${value}</us-gaap:${tag}>`);
  return `<?xml version="1.0"?><xbrl><unit id="usd"><measure>iso4217:USD</measure></unit>${contexts.join("")}${values.join("")}</xbrl>`;
}
const names = (labels: Record<string, object>) => ({ instance: { "x.htm": { tag: Object.fromEntries(Object.entries(labels).map(([key, role]) => [key, { lang: { "en-us": { role } } }])) } } });
const M = 1e6;

const LABELS = names({
  x_PhoneMember: { terseLabel: "Phones", label: "Phone [Member]" }, x_TabletMember: { label: "Tablets [Member]" }, "us-gaap_ServiceMember": { terseLabel: "Services" }, "us-gaap_ProductMember": { terseLabel: "Products" },
  country_US: { terseLabel: "U.S. Plans" }, x_RestMember: { terseLabel: "Rest of world:" }, x_CloudMember: { terseLabel: "Cloud &amp; data (Segment)" }, x_OfficeMember: { label: "Office Segment [Member]" },
});

describe("salesSplit", () => {
  it("reads sales by product, with the year before, largest first", () => {
    const split = salesSplit(report([
      { value: 100 * M }, { value: 80 * M, ...BEFORE },
      { value: 30 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" } }, { value: 20 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" }, ...BEFORE },
      { value: 70 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, { value: 60 * M, dims: { [PRODUCT]: "x:PhoneMember" }, ...BEFORE },
    ]), LABELS);
    expect(split).toEqual({
      end: "2025-12-31", currency: "USD", total: 100 * M, before: 80 * M,
      product: [{ name: "Phones", value: 70 * M, before: 60 * M }, { name: "Services", value: 30 * M, before: 20 * M }],
    });
  });

  it("leaves out a subtotal of parts that are shown", () => {
    const split = salesSplit(report([
      { value: 100 * M }, { value: 70 * M, dims: { [PRODUCT]: "us-gaap:ProductMember" } }, { value: 45 * M, dims: { [PRODUCT]: "x:PhoneMember" } },
      { value: 25 * M, dims: { [PRODUCT]: "x:TabletMember" } }, { value: 30 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" } },
    ]), LABELS);
    expect(split?.product?.map((p) => p.name)).toEqual(["Phones", "Services", "Tablets"]);
  });

  it("shows nothing when the parts do not make the total, or something is left over that is no subtotal", () => {
    const short = report([{ value: 100 * M }, { value: 45 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, { value: 25 * M, dims: { [PRODUCT]: "x:TabletMember" } }]);
    expect(salesSplit(short, LABELS)).toBeNull();
    // 60 + 40 makes 100, but 13 belongs to neither: the parts may be a coincidence.
    const loose = report([{ value: 100 * M }, { value: 60 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, { value: 40 * M, dims: { [PRODUCT]: "x:TabletMember" } }, { value: 13 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" } }]);
    expect(salesSplit(loose, LABELS)).toBeNull();
  });

  it("allows for rounding, one unit of the last figure for each part", () => {
    const parts = (second: number) => report([{ value: 100 * M }, { value: 33 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, { value: second * M, dims: { [PRODUCT]: "x:TabletMember" } }, { value: 34 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" } }]);
    expect(salesSplit(parts(32), LABELS)?.product).toHaveLength(3);
    expect(salesSplit(parts(28), LABELS)).toBeNull();
  });

  it("names countries itself, because a company may label the same tag for its pension plan", () => {
    const split = salesSplit(report([{ value: 100 * M }, { value: 60 * M, dims: { [REGION]: "country:US" } }, { value: 25 * M, dims: { [REGION]: "country:DE" } }, { value: 15 * M, dims: { [REGION]: "x:RestMember" } }]), LABELS);
    expect(split?.region?.map((p) => p.name)).toEqual(["United States", "Germany", "Rest of world"]);
  });

  it("reads segments reported as operating segments, tidies their names, and ignores the parts that cancel between them", () => {
    const op = { [CONSOLIDATION]: "us-gaap:OperatingSegmentsMember" };
    const split = salesSplit(report([
      { value: 100 * M, tag: "Revenues" }, { value: 60 * M, tag: "Revenues", dims: { [SEGMENT]: "x:CloudMember", ...op } }, { value: 40 * M, tag: "Revenues", dims: { [SEGMENT]: "x:OfficeMember", ...op } },
      { value: -5 * M, tag: "Revenues", dims: { [SEGMENT]: "x:CloudMember", [CONSOLIDATION]: "us-gaap:IntersegmentEliminationMember" } },
    ]), LABELS);
    expect(split?.segment).toEqual([{ name: "Cloud & data", value: 60 * M, before: null }, { name: "Office", value: 40 * M, before: null }]);
  });

  it("uses the newest full year, not a quarter or an older year", () => {
    const split = salesSplit(report([
      { value: 25 * M, from: "2025-10-01", to: "2025-12-31" }, { value: 80 * M, ...BEFORE }, { value: 50 * M, dims: { [PRODUCT]: "x:PhoneMember" }, ...BEFORE }, { value: 30 * M, dims: { [PRODUCT]: "x:TabletMember" }, ...BEFORE }, { value: 100 * M },
    ]), LABELS);
    expect(split).toBeNull();
  });

  it("gives no earlier figures when the earlier parts do not make the earlier total", () => {
    const split = salesSplit(report([
      { value: 100 * M }, { value: 80 * M, ...BEFORE }, { value: 70 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, { value: 30 * M, dims: { [PRODUCT]: "us-gaap:ServiceMember" } }, { value: 40 * M, dims: { [PRODUCT]: "x:PhoneMember" }, ...BEFORE },
    ]), LABELS);
    expect(split?.product?.map((p) => p.before)).toEqual([null, null]);
  });

  it("shows a small difference to the total as its own line, and refuses a large one", () => {
    const parts = (second: number) => report([{ value: 1000 * M }, { value: 990 * M, ...BEFORE }, { value: 600 * M, dims: { [SEGMENT]: "x:CloudMember" } }, { value: second * M, dims: { [SEGMENT]: "x:OfficeMember" } }, { value: 590 * M, dims: { [SEGMENT]: "x:CloudMember" }, ...BEFORE }, { value: 390 * M, dims: { [SEGMENT]: "x:OfficeMember" }, ...BEFORE }]);
    expect(salesSplit(parts(388), LABELS)?.segment).toEqual([{ name: "Cloud & data", value: 600 * M, before: 590 * M }, { name: "Office", value: 388 * M, before: 390 * M }, { name: REMAINDER, value: 12 * M, before: 10 * M }]);
    expect(salesSplit(parts(410), LABELS)?.segment?.at(-1)).toEqual({ name: REMAINDER, value: -10 * M, before: 10 * M });
    expect(salesSplit(parts(350), LABELS)).toBeNull();
  });

  it("does not pass off a subtotal or a figure tagged twice as a small difference", () => {
    const parts = (extra: number[]) => report([{ value: 1000 * M }, { value: 985 * M, dims: { [PRODUCT]: "x:PhoneMember" } }, ...extra.map((value, i) => ({ value: value * M, dims: { [PRODUCT]: ["x:TabletMember", "x:CloudMember", "x:OfficeMember"][i] } }))]);
    expect(salesSplit(parts([15, 9, 6]), LABELS)?.product?.map((p) => p.value / M)).toEqual([985, 9, 6]);
    expect(salesSplit(parts([15, 15]), LABELS)).toBeNull();
  });

  it("refuses a part that only means all segments together", () => {
    const split = salesSplit(report([{ value: 100 * M }, { value: 98 * M, dims: { [SEGMENT]: "us-gaap:ReportableSegmentAggregationBeforeOtherOperatingSegmentMember" } }, { value: 2 * M, dims: { [SEGMENT]: "us-gaap:AllOtherSegmentsMember" } }]),
      names({ "us-gaap_ReportableSegmentAggregationBeforeOtherOperatingSegmentMember": { terseLabel: "Reportable segments" }, "us-gaap_AllOtherSegmentsMember": { terseLabel: "All other" } }));
    expect(split).toBeNull();
  });

  it("does not repeat a split that is the same by product and by segment", () => {
    const split = salesSplit(report([{ value: 100 * M }, ...[PRODUCT, SEGMENT].flatMap((axis) => [{ value: 60 * M, dims: { [axis]: "x:CloudMember" } }, { value: 40 * M, dims: { [axis]: "x:OfficeMember" } }])]), LABELS);
    expect(split?.product).toBeUndefined();
    expect(split?.segment).toHaveLength(2);
  });

  it("reads a foreign company's report under international rules, in its own currency", () => {
    const xml = report([{ value: 100 * M, tag: "Revenue" }, { value: 60 * M, tag: "Revenue", dims: { "ifrs-full:GeographicalAreasAxis": "country:JP" } }, { value: 40 * M, tag: "Revenue", dims: { "ifrs-full:GeographicalAreasAxis": "x:RestMember" } }]).replaceAll("us-gaap:Revenue", "ifrs-full:Revenue").replace("iso4217:USD", "iso4217:JPY");
    expect(salesSplit(xml, LABELS)).toMatchObject({ currency: "JPY", total: 100 * M, region: [{ name: "Japan" }, { name: "Rest of world" }] });
  });

  it("answers null for a report without figures", () => {
    expect(salesSplit("", LABELS)).toBeNull();
    expect(salesSplit("<html>Undeclared Automated Tool</html>", null)).toBeNull();
  });
});

describe("reportFiles", () => {
  it("finds the tagged data beside a report", () => {
    expect(reportFiles("https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm")).toEqual({
      data: "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926_htm.xml",
      names: "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/MetaLinks.json",
    });
    expect(reportFiles("https://www.sec.gov/Archives/edgar/data/1/2/report.txt")).toBeNull();
    expect(reportFiles("https://example.com/a/b.htm")).toBeNull();
  });
});

describe("salesDue", () => {
  const url = (n: number) => `https://www.sec.gov/Archives/edgar/data/1/${n}/a.htm`;
  const row = (symbol: string, yearly: number | null, read: number | null) => ({ symbol, cik: 1, sales_from: read === null ? null : url(read), filings: [{ form: "10-Q", date: "2026-11-01", items: [], url: url(99) }, ...(yearly === null ? [] : [{ form: "10-K", date: "2026-02-01", items: [], url: url(yearly) }, { form: "10-K", date: "2025-02-01", items: [], url: url(1) }])] });

  it("asks for a company's newest yearly report until it has been read", () => {
    expect(salesDue([row("NEW", 5, null), row("DONE", 5, 5), row("NEWER", 6, 5), row("NONE", null, null), { symbol: "EMPTY", cik: 1, sales_from: null, filings: null }])).toEqual([
      { symbol: "NEW", cik: 1, report: url(5) }, { symbol: "NEWER", cik: 1, report: url(6) },
    ]);
  });
});

describe("a yearly report that cannot be read", () => {
  it("does without a names file that is broken at the source, and asks again after a dropped connection", () => {
    // Brookfield Business Partners' report for 2025: a quote mark is missing, so it can never be read.
    const broken = (() => { try { return JSON.parse('{"doc": "Financial liabilities]\n }'); } catch (err) { return err; } })();
    expect(unreadNames(broken)).toEqual({ status: 404, body: null });
    expect(unreadNames(new DOMException("timed out", "TimeoutError"))).toEqual({ status: 0, body: null });
  });

  it("is not taken for the regulator turning us away when only a few were asked for", () => {
    expect(isTurnedAway(0, 2)).toBe(false);
    expect(isTurnedAway(0, 60)).toBe(true);
    expect(isTurnedAway(29, 60)).toBe(true);
    expect(isTurnedAway(58, 60)).toBe(false);
  });
});
