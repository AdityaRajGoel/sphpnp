import { describe, expect, it } from "vitest";
import { activeStreams, collapseItems, DEFAULT_FILTERS, filtersFromParams, HUB_MAX_PAGE, periodStart, searchText, totalLabel, type HubItem } from "@/lib/updates-hub";

const item = (over: Partial<HubItem>): HubItem => ({
  key: "nse|a", source: "nse", tag: "Results", at: "2026-12-11T10:00:00.000Z", symbol: "RELIANCE", company: null, title: "t", links: [], alsoOn: [], ...over,
});

describe("totalLabel", () => {
  it("gives the number the server counted, and no more than a bound where it guessed", () => {
    expect([10, 1000, 23_654].map(totalLabel)).toEqual(["10", "1,000", "over 1,000"]);
  });
});

describe("collapseItems", () => {
  it("keeps one row for the same (source, url) key", () => {
    expect(collapseItems([item({}), item({})])).toHaveLength(1);
  });
  it("folds a BSE twin into the NSE row and keeps both links", () => {
    const nse = item({ key: "nse|1", links: [{ label: "PDF", url: "https://nse.example/1.pdf" }] });
    const bse = item({ key: "bse|9", source: "bse", at: "2026-12-11T10:05:00.000Z", links: [{ label: "PDF", url: "https://bse.example/9.pdf" }] });
    const out = collapseItems([bse, nse]);
    expect(out).toHaveLength(1);
    expect(out[0].source).toBe("nse");
    expect(out[0].alsoOn).toEqual(["bse"]);
    expect(out[0].links.map((l) => l.url)).toEqual(["https://nse.example/1.pdf", "https://bse.example/9.pdf"]);
  });
  it("does not fold different stocks, days or event types", () => {
    const base = item({ key: "nse|1" });
    expect(collapseItems([base, item({ key: "bse|1", source: "bse", symbol: "TCS" })])).toHaveLength(2);
    expect(collapseItems([base, item({ key: "bse|2", source: "bse", at: "2026-12-12T10:00:00.000Z" })])).toHaveLength(2);
    expect(collapseItems([base, item({ key: "bse|3", source: "bse", tag: "Filing" })])).toHaveLength(2);
  });
  it("never folds ordinary press releases, which can repeat in a day", () => {
    const a = item({ key: "nse|1", tag: "Filing" });
    const b = item({ key: "bse|1", source: "bse", tag: "Filing" });
    expect(collapseItems([a, b])).toHaveLength(2);
  });
  it("sorts newest first", () => {
    const out = collapseItems([item({ key: "x", symbol: null, at: "2026-12-10T00:00:00Z" }), item({ key: "y", symbol: null, at: "2026-12-11T00:00:00Z" })]);
    expect(out.map((i) => i.key)).toEqual(["y", "x"]);
  });
});

describe("filtersFromParams", () => {
  it("reads valid values", () => {
    const f = filtersFromParams(new URLSearchParams("source=bse&type=results&stock=reliance&q=dividend&period=7d&routine=1&page=3"));
    expect(f).toEqual({ source: "bse", type: "results", stock: "RELIANCE", q: "dividend", period: "7d", routine: true, page: 3 });
  });
  it("falls back to defaults on junk and caps the page", () => {
    const f = filtersFromParams(new URLSearchParams("source=x&type=routine&stock=<script>&period=never&page=999999"));
    expect(f).toEqual({ ...DEFAULT_FILTERS, page: HUB_MAX_PAGE });
  });
});

describe("activeStreams", () => {
  it("runs every stream by default", () => expect(activeStreams(DEFAULT_FILTERS)).toEqual({ nse: true, bse: true, regulatory: true }));
  it("leaves out regulators when a stock is chosen", () => expect(activeStreams({ ...DEFAULT_FILTERS, stock: "TCS" }).regulatory).toBe(false));
  it("limits to one exchange by source", () => expect(activeStreams({ ...DEFAULT_FILTERS, source: "bse" })).toEqual({ nse: false, bse: true, regulatory: false }));
  it("limits to regulators by type", () => expect(activeStreams({ ...DEFAULT_FILTERS, type: "regulators" })).toEqual({ nse: false, bse: false, regulatory: true }));
});

describe("search and period", () => {
  it("strips pattern and separator characters from the search text", () => expect(searchText(' 50%_off, (x) "y" ')).toBe("50 off x y"));
  it("starts today at midnight IST", () => expect(periodStart("today", Date.parse("2026-12-11T20:00:00Z"))).toBe("2026-12-11T18:30:00.000Z"));
  it("has no start for all", () => expect(periodStart("all")).toBeNull());
});
