import { describe, expect, it } from "vitest";
import {
  cleanSectionLines, dropEmptyRows, hideEmptyCategoryApplications, isKeyValueTable,
  isPriceJourneyTable, unifyRupeeColumns,
} from "@/lib/ipo-sections";
import { isFigureColumn, tidySectionCell } from "@/lib/ipo";

describe("cleanSectionLines", () => {
  it("drops scraped widget lines and everything after the news heading", () => {
    const lines = [
      "The Core4 Engineers IPO is subscribed 5.44 times.",
      "Reload", "Total Applications: 3,148", "*Market Maker portion is not included to NII/HNI.",
      "📰 Core4 Engineers Ltd. - News Updates", "Core4 Engineers IPO Fully Subscribed 5.44x",
    ];
    expect(cleanSectionLines(lines)).toEqual(["The Core4 Engineers IPO is subscribed 5.44 times."]);
  });
  it("drops the pointer to another site's subscription data and its reload button", () => {
    expect(cleanSectionLines([
      "The EAAA India Alternatives IPO subscription status. Full data available on IPOMatrix.com.",
      "Reload Subscription",
      "The Core4 Engineers IPO is subscribed 5.44 times.",
    ])).toEqual(["The Core4 Engineers IPO is subscribed 5.44 times."]);
  });
  it("drops dangling link captions but keeps prose", () => {
    expect(cleanSectionLines(["Check IPO Performance…", "Check IPO Peer Comparison here.", "View More &raquo;", "Real sentence."])).toEqual(["Real sentence."]);
  });
});

describe("tidySectionCell identifiers", () => {
  it("never groups phone numbers, PINs or codes", () => {
    expect(tidySectionCell("6353152513")).toBe("6353152513");
    expect(tidySectionCell("364060", "PIN Code")).toBe("364060");
    expect(tidySectionCell("544903", "BSE Script Code")).toBe("544903");
    expect(tidySectionCell("1600", "Shares")).toBe("1,600");
    expect(tidySectionCell("5000000")).toBe("50,00,000");
  });
});

describe("hideEmptyCategoryApplications", () => {
  const header = ["Category", "Subscription (x)", "Shares Offered", "Shares bid for", "Total Applications"];
  it("shows a dash for categories when only the total has applications", () => {
    const rows = [header, ["QIB", "5", "1", "2", "0"], ["Retail", "2", "1", "2", "0"], ["Total", "5.44", "3", "4", "3,148"]];
    expect(hideEmptyCategoryApplications(rows).map((r) => r[4])).toEqual(["Total Applications", "—", "—", "3,148"]);
  });
  it("leaves real counts alone", () => {
    const rows = [header, ["QIB", "5", "1", "2", "10"], ["Total", "5", "3", "4", "30"]];
    expect(hideEmptyCategoryApplications(rows)).toEqual(rows);
  });
});

describe("unifyRupeeColumns", () => {
  it("gives a price column two decimals when any value has paise", () => {
    const rows = [["A", "₹741.8", "₹485"], ["B", "₹568.65", "₹300"]];
    expect(unifyRupeeColumns(rows)).toEqual([["A", "₹741.80", "₹485"], ["B", "₹568.65", "₹300"]]);
  });
});

describe("unifyRupeeColumns with a header row", () => {
  it("skips the header and pads the price column", () => {
    const rows = [["Company", "Listing Day Close"], ["A", "₹268.7"], ["B", "₹75.60"], ["C", "₹741"]];
    expect(unifyRupeeColumns(rows).map((r) => r[1])).toEqual(["Listing Day Close", "₹268.70", "₹75.60", "₹741.00"]);
  });
});

describe("table shape helpers", () => {
  it("recognises the peer price-journey cards", () => {
    expect(isPriceJourneyTable([["Issue", "₹485"], ["Listing day", "₹741.8"], ["Today", "₹1,550.4"]])).toBe(true);
    expect(isPriceJourneyTable([["Price Band", "₹1"], ["Lot Size", "2"]])).toBe(false);
  });
  it("drops heading rows and empty values", () => {
    const rows = [["Investor Category", "Shares", "%", "Max"], ["Firm Reservations"], ["Market Maker", "7", "", "12%"]];
    expect(dropEmptyRows(rows)).toEqual([rows[0], rows[2]]);
    expect(dropEmptyRows([["Share Holding Pre Issue", ""], ["Price", "1"]])).toEqual([["Price", "1"]]);
  });
  it("treats header-less two-column tables as key/value", () => {
    expect(isKeyValueTable([["a", "b"], ["c", "d"]])).toBe(true);
    expect(isKeyValueTable([["a", "b", "c"], ["c", "d", "e"], ["x", "y", "z"]])).toBe(false);
  });
});

describe("unifyRupeeColumns on plain decimal columns", () => {
  it("pads a PE column to the widest decimals, capped at two", () => {
    const rows = [["Company", "PE Ratio"], ["A", "35.4"], ["B", "46.32"], ["C", "—"], ["D", "12"]];
    expect(unifyRupeeColumns(rows).map((r) => r[1])).toEqual(["PE Ratio", "35.40", "46.32", "—", "12.00"]);
  });
  it("leaves integer-only columns and columns with text alone", () => {
    const ints = [["A", "10"], ["B", "2,000"]];
    expect(unifyRupeeColumns(ints)).toEqual(ints);
    const mixed = [["A", "35.4"], ["B", "n/a"]];
    expect(unifyRupeeColumns(mixed)).toEqual(mixed);
  });
  it("does not touch a column that already runs to three decimals", () => {
    const rows = [["A", "1.234"], ["B", "2.5"]];
    expect(unifyRupeeColumns(rows)).toEqual(rows);
  });
});

describe("tidySectionCell lone dashes", () => {
  it("turns a lone hyphen or en dash into an em dash", () => {
    expect(tidySectionCell("-")).toBe("—");
    expect(tidySectionCell(" – ")).toBe("—");
    expect(tidySectionCell("-5")).toBe("-5");
  });
});

describe("table columns of figures", () => {
  it("groups a share count that looks like a year, and leaves real years alone", () => {
    expect(tidySectionCell("1904", "S-HNI (Min)", "Shares")).toBe("1,904");
    expect(tidySectionCell("2026", "Year", "Period")).toBe("2026");
  });

  it("counts NA as an empty figure, unless the whole column is NA", () => {
    expect(isFigureColumn(["NA", "10,040", "5,020", "—"])).toBe(true);
    expect(isFigureColumn(["NA", "NA"])).toBe(false);
    expect(isFigureColumn(["Corporate", "10,040"])).toBe(false);
  });
});
