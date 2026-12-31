import { describe, expect, it } from "vitest";
import { THEMES, themeBySlug, themePath } from "@/data/themes";
import { themeRoutes } from "../../scripts/lib/theme-routes.mjs";
import { asFiled, filedShare, isShell, levelTicks, rebased, stepRows, themeFacts, themesOf, touchesTheme, type FiledLines, type StepRow } from "@/lib/themes";
import type { StoredEvent } from "@/lib/company-events";
import filed from "./fixtures/theme-filed-lines.json";

type Raw = Record<string, { report?: [string, number][]; segment?: [string, number][] }>;
const linesOf = (symbol: string): FiledLines => {
  const raw = (filed as unknown as Raw)[symbol];
  return {
    report: raw?.report ? { lines: raw.report.map(([name, pct]) => ({ name, pct })), period_end: "2026-03-31", url: null } : null,
    segment: raw?.segment ? asFiled(raw.segment.map(([name, revenue]) => ({ name, revenue })), "2026-09-30", null) : null,
  };
};
const event = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: "k", symbol: "X", company: null, kind: "order", event_date: "2026-12-01", filed_at: "2026-12-01T10:00:00Z", party: null, party_symbol: null, country: null, abroad: null,
  amount: null, pct: null, title: null, detail: null, timeline: null, is_update: false, extra: {}, source_url: "https://example.org", ...over,
} as StoredEvent);

describe("every company on a theme page", () => {
  for (const theme of THEMES) {
    for (const step of theme.steps) {
      it(`${theme.title}, ${step.title}: is there because of something it filed`, () => {
        expect(step.companies.length).toBeGreaterThan(0);
        for (const { symbol, proof } of step.companies) {
          if (proof.from === "notice") {
            expect(proof.date, symbol).toMatch(/^\d{4}-\d\d-\d\d$/);
            expect(proof.url, symbol).toMatch(/^https:\/\/(www\.bseindia\.com|nsearchives\.nseindia\.(in|com))\//);
          } else {
            const share = filedShare(proof, linesOf(symbol));
            expect(share, `${symbol} no longer files ${proof.lines.join(" + ")}`).not.toBeNull();
            expect(share!, symbol).toBeGreaterThan(0);
            expect(share!, symbol).toBeLessThanOrEqual(100.5);
          }
        }
      });
    }
  }
  it("appears once in a theme", () => {
    for (const t of THEMES) {
      const symbols = t.steps.flatMap((s) => s.companies.map((c) => c.symbol));
      expect(new Set(symbols).size, t.slug).toBe(symbols.length);
    }
  });
  it("carries no advice or forecast of its own", () => {
    const words = JSON.stringify(THEMES.map((t) => ({ ...t, figures: [] })));
    expect(words).not.toMatch(/\b(best|top pick|beneficiar\w*|upside|outperform\w*|undervalued|own the theme|worth buying|market leader)\b/i);
  });
  it("cites an official page for every government figure", () => {
    for (const f of THEMES.flatMap((t) => t.figures)) expect(f.url).toMatch(/^https:\/\/www\.pib\.gov\.in\//);
  });
});

describe("filedShare", () => {
  const lines = (rows: [string, number][]): FiledLines => ({ report: { lines: rows.map(([name, pct]) => ({ name, pct })), period_end: "2026-03-31", url: null }, segment: null });
  it("counts a line once when two names both fit it", () => {
    const share = filedShare({ from: "report", lines: ["Optical fibre cable", "Optical fibre"] }, lines([["Optical fibre cable", 66.7], ["Optical fibre", 4.6]]));
    expect(share).toBeCloseTo(71.3);
  });
  it("adds a line the company filed in two halves", () => {
    expect(filedShare({ from: "report", lines: ["Telecom Services"] }, lines([["Telecom Services", 17.5], ["Telecom Services", 17.5], ["Projects", 65]]))).toBe(35);
  });
  it("gives no share when one of the lines has been renamed, rather than a smaller one", () => {
    expect(filedShare({ from: "report", lines: ["Radars", "Missiles"] }, lines([["Radars", 40], ["Guided weapons", 30]]))).toBeNull();
  });
  it("gives no share for a notice or a missing report", () => {
    expect(filedShare({ from: "notice", date: "2026-01-01", says: "", url: "" }, lines([]))).toBeNull();
    expect(filedShare({ from: "segment", lines: ["Defence"] }, { report: null, segment: null })).toBeNull();
  });
  it("leaves a segment with negative or no sales out of the total", () => {
    expect(asFiled([{ name: "A", revenue: 60 }, { name: "B", revenue: 40 }, { name: "Between segments", revenue: -10 }, { name: "C", revenue: null }], "2026-09-30", null)?.lines).toEqual([{ name: "A", pct: 60 }, { name: "B", pct: 40 }]);
    expect(asFiled([], "2026-09-30", null)).toBeNull();
  });
});

describe("touchesTheme", () => {
  const theme = (slug: string) => themeBySlug(slug)!;
  it("matches on the work or the customer", () => {
    expect(touchesTheme(theme("data-centres"), event({ title: "Supply of an AI-ready Data Centre" }))).toBe(true);
    expect(touchesTheme(theme("defence"), event({ party: "Ministry of Defence" }))).toBe(true);
    expect(touchesTheme(theme("railways"), event({ party: "Chittaranjan Locomotive Works" }))).toBe(true);
  });
  it("is not fooled by words that only look alike", () => {
    expect(touchesTheme(theme("power-grid"), event({ title: "Automotive transmission parts" }))).toBe(false);
    expect(touchesTheme(theme("power-grid"), event({ title: "Semiconductor packaging line" }))).toBe(false);
    expect(touchesTheme(theme("railways"), event({ party: "Metro Brands Limited" }))).toBe(false);
    expect(touchesTheme(theme("railways"), event({ title: "Guard rail and trail lights" }))).toBe(true);
    expect(touchesTheme(theme("railways"), event({ title: "Trailers for ports" }))).toBe(false);
  });
});

describe("notices that only brush against the field", () => {
  const theme = (slug: string) => THEMES.find((t) => t.slug === slug)!;
  const event = (e: { title?: string; detail?: string; party?: string }) => ({ title: null, detail: null, party: null, ...e });
  it("leaves out a hospital on railway land", () => {
    expect(touchesTheme(theme("railways"), event({ title: "500-bed Super-Speciality Hospital on Railway land", party: "Rail Land Development Authority" }))).toBe(false);
  });
  it("leaves out a field named only deep in a long description", () => {
    const detail = `Undertaking EPC contracts across ${"residential buildings, commercial complexes, ".repeat(5)}data centres and other projects`;
    expect(touchesTheme(theme("data-centres"), event({ title: "Construction", detail }))).toBe(false);
    expect(touchesTheme(theme("data-centres"), event({ title: "Tie-up", detail: "Runs data centres in Chennai" }))).toBe(true);
  });
  it("calls a new company or a purchase of a few lakh rupees a shell, and nothing else", () => {
    expect(isShell({ kind: "new_company", amount: 100_000 })).toBe(true);
    expect(isShell({ kind: "new_company", amount: null })).toBe(true);
    expect(isShell({ kind: "acquisition", amount: 300_000 })).toBe(true);
    expect(isShell({ kind: "acquisition", amount: null })).toBe(false);
    expect(isShell({ kind: "new_company", amount: 500_000_000 })).toBe(false);
    expect(isShell({ kind: "capacity", amount: null })).toBe(false);
  });
});

describe("a company outside the main stock list", () => {
  it("still shows its market value and P/E", () => {
    const step = THEMES.find((t) => t.slug === "data-centres")!.steps.find((s) => s.companies.some((c) => c.symbol === "STLNETWORK"))!;
    const row = stepRows(step, undefined, undefined, new Map([["STLNETWORK", { market_cap_cr: 2190, pe: null }]])).find((r) => r.symbol === "STLNETWORK")!;
    expect([row.cap, row.pe, row.year]).toEqual([2190, null, null]);
  });
});

describe("electronics and electric vehicles", () => {
  const theme = (slug: string) => themeBySlug(slug)!;
  it("are themes with a filed share for part of their companies", () => {
    for (const slug of ["electronics", "electric-vehicles"]) {
      const symbols = theme(slug).steps.flatMap((s) => s.companies.map((c) => c.symbol));
      expect(symbols.length, slug).toBeGreaterThanOrEqual(10);
      expect(symbols.length, slug).toBeLessThanOrEqual(25);
    }
  });
  it("match notices about the work", () => {
    expect(touchesTheme(theme("electronics"), event({ title: "Purchase Order for manufacture and supply of PCBA" }))).toBe(true);
    expect(touchesTheme(theme("electronics"), event({ title: "Silicon carbide wafer plant" }))).toBe(true);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Supply of 100 electric buses" }))).toBe(true);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Battery cells", detail: "Lithium-ion cell plant" }))).toBe(true);
  });
  it("are not fooled by a pollution board, a locomotive or a battery for the grid", () => {
    expect(touchesTheme(theme("electronics"), event({ party: "Maharashtra Pollution Control Board", title: "PCB clearance" }))).toBe(false);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Traction motors for locomotive works" }))).toBe(false);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Lithium-ion battery energy storage system" }))).toBe(false);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Supply of 100 Lithium-ion Battery packs, 51.2 V" }))).toBe(false);
    expect(touchesTheme(theme("electric-vehicles"), event({ title: "Supply of Traction Motor Assemblies" }))).toBe(false);
  });
});

describe("the built pages", () => {
  it("cover the hub and every theme", () => {
    expect(new Set(themeRoutes())).toEqual(new Set(["/themes", ...THEMES.map((t) => themePath(t.slug))]));
  });
});

describe("themesOf", () => {
  it("names every theme a company is in, with the step", () => {
    expect(themesOf("KEC").map((m) => [m.theme.slug, m.step.id])).toEqual([["railways", "track"], ["power-grid", "build"]]);
    expect(themesOf("NOSUCH")).toEqual([]);
  });
});

describe("rebased", () => {
  const day = (trade_date: string, close: number | null) => ({ trade_date, close });
  it("starts both lines at 100 on the first shared day", () => {
    const line = rebased([day("2026-01-01", 50), day("2026-01-02", 55), day("2026-01-05", 60)], [day("2026-01-02", 200), day("2026-01-05", 210)], "2026-01-01");
    expect(line).toEqual([{ date: "2026-01-02", theme: 100, nifty: 100 }, { date: "2026-01-05", theme: (60 / 55) * 100, nifty: 105 }]);
  });
  it("is empty when the two never share a day", () => {
    expect(rebased([day("2026-01-01", 50)], [day("2026-01-02", null)], "2026-01-01")).toEqual([]);
  });
});

describe("levelTicks", () => {
  it("steps in round numbers that cover the lines", () => {
    expect(levelTicks([68.4, 101.2])).toEqual([60, 70, 80, 90, 100, 110]);
    expect(levelTicks([95, 104])).toEqual([95, 100, 105]);
    expect(levelTicks([90, 262])).toEqual([50, 100, 150, 200, 250, 300]);
  });
});

describe("themeFacts", () => {
  const row = (over: Partial<StepRow>): StepRow => ({ symbol: "A", name: "A", makes: "", share: null, line: null, proof: { from: "notice", date: "2026-01-01", says: "", url: "" }, filedOn: null, filedUrl: null, cap: null, pe: null, growth: null, year: null, ...over });
  it("says how many companies depend on the theme, and what was ordered", () => {
    const facts = themeFacts(themeBySlug("defence")!, [row({ share: 90 }), row({ symbol: "B", share: 50 }), row({ symbol: "C", share: 9 }), row({ symbol: "D" })],
      [event({ amount: 5e9, party: "Ministry of Defence" }), event({ event_key: "2", symbol: "Y", amount: null })], "2026-11-13");
    expect(facts[0]).toBe("1 of the 3 companies with a filed share makes more than half of its sales from the products listed here.");
    expect(facts[1]).toBe("Since 13 Nov 2026, companies have announced 2 orders in this field; the 1 with a value comes to ₹500 Cr.");
  });
  it("says nothing about orders when there were none", () => {
    expect(themeFacts(themeBySlug("solar")!, [row({})], [], "2026-11-13")).toEqual([]);
  });
});
