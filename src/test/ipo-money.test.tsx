import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import IPOPageSections from "@/components/ipo/IPOPageSections";
import type { IpoCompanyFacts, IpoPageSection } from "@/lib/ipo";
import { CUT_SHORT_NOTE, isCutShort, withProspectusMoney } from "@/lib/ipo-money";

const ADVERT = ["🔒 Preview Limited Full data is available exclusively on Example.com. 🔑 Login to View All Records →"];
const OBJECTS: IpoPageSection = {
  title: "IPO Objects of the Issue", lines: ["The Company proposes to utilise the Net Proceeds from the Issue towards the following objects:"],
  tables: [[["#", "Issue Objects", "Est Amt (₹ Cr.)"], ["1", "Working capital", "110.00"], ["2", "New plant", "40.00"], ADVERT]],
};
const TIMETABLE: IpoPageSection = { title: "IPO Timetable", lines: ["Opens on 26 December."], tables: [] };
const FACTS = {
  document_kind: "prospectus", document_url: "https://nsearchives.nseindia.com/corporate/sample.pdf", document_date: "2026-12-18",
  money: {
    uses: [{ label: "Working capital", amount: 1_100_000_000 }, { label: "New plant", amount: 400_000_000 }, { label: "General corporate purposes", amount: 212_500_000 }],
    expenses: [{ label: "Registrar", amount: 500_000 }, { label: "Lead manager", amount: 12_000_000 }],
  },
} as IpoCompanyFacts;
const NONE = { ...FACTS, money: { uses: [], expenses: [] } };

describe("what the money is for, from the prospectus", () => {
  it("takes the place of the table the source cut short, with a total", () => {
    const [objects, timetable, expenses] = withProspectusMoney([OBJECTS, TIMETABLE], FACTS);
    expect(objects.title).toBe("IPO Objects of the Issue");
    expect(objects.tables).toEqual([[
      ["#", "Issue Objects", "Amount (₹ Cr)"], ["1", "Working capital", "110.00"], ["2", "New plant", "40.00"], ["3", "General corporate purposes", "21.25"], ["", "Total", "171.25"],
    ]]);
    expect(objects.lines).toEqual([OBJECTS.lines[0], "As printed in the prospectus, 18 Dec 2026."]);
    expect(timetable).toBe(TIMETABLE);
    expect(expenses.title).toBe("IPO Expenses");
    expect(expenses.tables[0].at(-1)).toEqual(["", "Total", "1.25"]);
  });

  it("leaves a table whose amounts the document does not have, as an earlier draft's", () => {
    const later: IpoPageSection = { ...OBJECTS, tables: [[OBJECTS.tables[0][0], ["1", "Working capital", "115.00"], ["2", "New plant", "40.00"], ADVERT]] };
    expect(withProspectusMoney([later], FACTS)[0]).toBe(later);
    const rounded: IpoPageSection = { ...OBJECTS, tables: [[OBJECTS.tables[0][0], ["1", "Working capital", "₹110.01"], ADVERT]] };
    expect(withProspectusMoney([rounded], FACTS)[0]).not.toBe(rounded);
  });

  it("leaves the sections alone when the prospectus gave no table", () => {
    expect(withProspectusMoney([OBJECTS, TIMETABLE], NONE)).toEqual([OBJECTS, TIMETABLE]);
    expect(withProspectusMoney([OBJECTS], null)).toEqual([OBJECTS]);
    expect(withProspectusMoney([OBJECTS], { ...FACTS, money: undefined })).toEqual([OBJECTS]);
  });
});

describe("a table the source cut short", () => {
  it("is known by the notice in its place", () => {
    expect(isCutShort(OBJECTS)).toBe(true);
    expect(isCutShort(TIMETABLE)).toBe(false);
  });

  it("says so on the page, without the notice and without a chart of part of the money", () => {
    const { container } = render(<MemoryRouter><IPOPageSections sections={[OBJECTS]} fetchedAt={null} /></MemoryRouter>);
    expect(screen.getByText(CUT_SHORT_NOTE)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Preview Limited|Login/);
    expect(container).not.toHaveTextContent("earmarked");
    expect(screen.getByRole("rowheader", { name: "1" })).toBeInTheDocument();
  });

  it("keeps its chart when it is whole", () => {
    const [whole] = withProspectusMoney([OBJECTS], FACTS);
    const { container } = render(<MemoryRouter><IPOPageSections sections={[whole]} fetchedAt={null} /></MemoryRouter>);
    expect(container).toHaveTextContent("What the proceeds are earmarked for (₹ Cr)");
    expect(screen.queryByText(CUT_SHORT_NOTE)).toBeNull();
  });
});
