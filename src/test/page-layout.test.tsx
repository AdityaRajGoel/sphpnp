import { hasCompanySection } from "@/hooks/use-company-profile";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import TileGrid from "@/components/ui/tile-grid";
import { tileColumns } from "@/lib/tile-grid";
import { layoutSections, sectionHeight } from "@/lib/ipo-section-layout";
import { issueSplit } from "@/lib/ipo-insights";
import type { Ipo, IpoPageSection } from "@/lib/ipo";

const kv = (title: string, rows: number): IpoPageSection =>
  ({ title, lines: [], tables: [Array.from({ length: rows }, (_, i) => [`Label ${i}`, `Value ${i}`])] }) as IpoPageSection;
const wide = (title: string): IpoPageSection =>
  ({ title, lines: [], tables: [[["Category", "Shares", "Amount", "Share"], ["QIB", "1", "2", "3"]]] }) as IpoPageSection;
const titles = (rows: IpoPageSection[][]) => rows.map((row) => row.map((s) => s.title));

describe("tileColumns", () => {
  it("puts a short set on one row", () => {
    expect([1, 2, 3, 4].map((n) => tileColumns(n, 4))).toEqual([1, 2, 3, 4]);
  });
  it("picks the count that fills the last row", () => {
    expect(tileColumns(10, 5)).toBe(5);
    expect(tileColumns(9, 4)).toBe(3);
    expect(tileColumns(6, 4)).toBe(3);
    expect(tileColumns(7, 6)).toBe(4);
  });
  it("never leaves one tile alone when another count avoids it", () => {
    for (const max of [3, 4, 5, 6]) for (let n = max + 1; n < 16; n++) {
      const alone = n % tileColumns(n, max) === 1;
      const avoidable = Array.from({ length: max }, (_, i) => i + 1).filter((c) => c >= Math.ceil(max * 0.6)).some((c) => n % c !== 1);
      expect(alone && avoidable, `${n} tiles, at most ${max}`).toBe(false);
    }
  });
});

describe("TileGrid", () => {
  it("counts only the tiles that render", () => {
    const { container } = render(<TileGrid desktop={5}><p>a</p>{null}{false}<p>b</p><p>c</p></TileGrid>);
    expect((container.firstChild as HTMLElement).style.getPropertyValue("--tiles-desktop")).toBe("3");
  });
  it("renders nothing without tiles", () => {
    const { container } = render(<TileGrid>{null}</TileGrid>);
    expect(container.firstChild).toBeNull();
  });
});

describe("layoutSections", () => {
  it("pairs neighbours of about the same height and gives the rest a full row, in order", () => {
    const rows = layoutSections([kv("Details", 18), kv("Timetable", 7), kv("Lots", 6), wide("Reservation"), kv("Registrar", 3)]);
    expect(titles(rows)).toEqual([["Details"], ["Timetable", "Lots"], ["Reservation"], ["Registrar"]]);
  });
  it("keeps a section with a chart on its own row", () => {
    const rows = layoutSections([kv("Valuation", 5), kv("KPI", 5)], (s) => s.title === "KPI");
    expect(titles(rows)).toEqual([["Valuation"], ["KPI"]]);
  });
  it("counts long values as extra lines", () => {
    const long = { title: "Objects", lines: [], tables: [[["Use", "x".repeat(200)]]] } as unknown as IpoPageSection;
    expect(sectionHeight(long)).toBeGreaterThan(sectionHeight(kv("One", 1)) + 80);
  });
});

describe("issueSplit", () => {
  const ipo = (o: Partial<Ipo>) => ({ sale_type: null, issue_size_crore: null, fresh_issue_crore: null, ofs_crore: null, ...o }) as Ipo;
  it("works out an unpublished fresh issue from the issue size", () => {
    expect(issueSplit(ipo({ sale_type: "Fresh capital cum OFS", issue_size_crore: 51.29, ofs_crore: 4.5 }))).toEqual({ fresh: 46.79, ofs: 4.5, wholeOfs: false });
  });
  it("calls an issue all offer for sale only when its own record says so", () => {
    expect(issueSplit(ipo({ sale_type: "OFS only", issue_size_crore: 2830, ofs_crore: 2830 })).wholeOfs).toBe(true);
    expect(issueSplit(ipo({ sale_type: "Fresh capital cum OFS", ofs_crore: 4.5 })).wholeOfs).toBe(false);
    expect(issueSplit(ipo({ ofs_crore: 4.5 })).wholeOfs).toBe(false);
  });
  it("keeps published figures as they are", () => {
    expect(issueSplit(ipo({ sale_type: "Fresh capital cum OFS", issue_size_crore: 100, fresh_issue_crore: 60, ofs_crore: 41 }))).toEqual({ fresh: 60, ofs: 41, wholeOfs: false });
  });
});

describe("hasCompanySection", () => {
  const none = { governance: null, sustainability: null };
  it("leaves the row out once nothing is known to be inside", () => {
    expect(hasCompanySection({ isPending: false, data: null }, none)).toBe(false);
    expect(hasCompanySection({ isPending: false, data: null }, null)).toBe(false);
  });
  it("keeps it while loading, and for a profile or a board filing alone", () => {
    expect(hasCompanySection({ isPending: true }, null)).toBe(true);
    expect(hasCompanySection({ isPending: false, data: {} }, null)).toBe(true);
    expect(hasCompanySection({ isPending: false, data: null }, { ...none, governance: {} })).toBe(true);
  });
});
