import { describe, expect, it } from "vitest";
import { quarterName } from "@/lib/market-reports";
import { growthReport, industryReport, jobsReport, monthDate, plainName, pricesReport, quarterDate, reportRow, type Row, type SpendingKey } from "../../supabase/functions/_shared/india-economy";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("dates and names", () => {
  it("reads months and financial-year quarters, the last of which is in the next year", () => {
    expect(monthDate("2026", "November")).toBe("2026-11-01");
    expect(monthDate(2026, "Nov")).toBeNull();
    expect(["Q1", "Q2", "Q3", "Q4"].map((q) => quarterDate("2026-27", q))).toEqual(["2026-04-01", "2026-07-01", "2026-10-01", "2027-01-01"]);
    expect(quarterDate("2026", "Q1")).toBeNull();
    expect([quarterName("2026-07-01"), quarterName("2027-01-01")]).toEqual(["Jul to Sept 2026", "Jan to Mar 2027"].map((s) => expect.stringMatching(s.replace("Sept", "Sept?"))));
  });
  it("writes the ministry's names plainly", () => {
    expect(["Manufacture Of Textiles", ".Processing Of Coffee And Tea", "Consumer Durables", "ATF", "Infrastructure/ Construction Goods", "Electricity & Gas Supply", "Manufacture of Fabricated Metal Products, Except Machinery and Equipment",
      "Manufacture of Wood and Products of Wood and Cork, Except Furniture; Manufacture of Articles of Straw", "Other Manufacturing"].map(plainName))
      .toEqual(["Textiles", "Processing of coffee and tea", "Consumer durables", "ATF", "Infrastructure and construction goods", "Electricity and gas supply", "Fabricated metal products", "Wood and products of wood and cork", "Other manufacturing"]);
  });
});

describe("growth", () => {
  const YEARS = ["2024-25", "2025-26", "2026-27"];
  const quarters = YEARS.flatMap((year) => ["Q1", "Q2", "Q3", "Q4"].map((quarter) => ({ year, quarter }))).slice(0, 10);
  const nas = (value: (i: number) => [number, number], extra: Row = {}): Row[] => quarters.map((q, i) => ({ ...q, ...extra, constant_price: String(value(i)[0]), current_price: String(value(i)[1]) }));
  const industries = range(8).map((n) => `Industry ${n}`);
  const spending = (scale: number) => nas((i) => [scale * (100 + i), scale * (110 + i)]);
  const raw = {
    gdp: nas((i) => [1000 + i, 1100 + i]), gdpGrowth: nas((i) => [7 + i / 10, 9]).slice(4),
    gva: [...industries.flatMap((industry, n) => nas(() => [100, 100 + n], { industry })), ...nas(() => [800, 1000], { industry: "Total Gross Value Added" })],
    gvaGrowth: industries.flatMap((industry, n) => nas(() => [n - 2, 5], { industry })),
    years: [{ year: "2025-26", constant_price: "7.8", current_price: "8.6", revision: "Provisional Estimates" }, { year: "2024-25", constant_price: "7.2", current_price: "9.4", revision: "First Revised Estimates" }],
    spending: { households: spending(5), investment: spending(3), government: spending(1), exports: spending(2), imports: spending(2) } as Record<SpendingKey, Row[]>,
  };
  it("sets the newest quarter beside the one before and the year before", () => {
    const report = growthReport(raw);
    expect(report.period).toBe("2026-07-01");
    expect(report.quarters.at(-1)).toEqual({ period: "2026-07-01", real: 7.9, nominal: 9, size: 1109 });
    expect(report.quarters[0].real).toBeNull();
    expect(report.industries[0]).toEqual({ name: "Industry 7", size: 107, share: 10.7, now: 5, before: 5, yearAgo: 5 });
    expect(report.spending[0]).toEqual({ key: "households", size: 595, share: 53.7, now: 3.8, before: 3.8 });
    expect(report.years.map((y) => y.year)).toEqual(["2025-26", "2024-25"]);
  });
  it("refuses a set with a part missing", () => {
    expect(() => growthReport({ ...raw, gva: raw.gva.filter((r) => r.industry !== "Industry 3") })).toThrow(/industries/);
    expect(() => growthReport({ ...raw, gdpGrowth: raw.gdpGrowth.slice(0, -1) })).toThrow(/newest quarter/);
    expect(() => growthReport({ ...raw, spending: { ...raw.spending, exports: [] } })).toThrow(/exports/);
  });
});

describe("prices", () => {
  const cpi = (over: Row): Row => ({ year: "2026", month: "November", state: "All India", sector: "Combined", division: "CPI (General)", group: null, item: null, inflation: "6.17", ...over });
  const divisions = (shift: number) => range(12).map((n) => cpi({ division: `Kind ${n}`, inflation: String(n + shift) }));
  const items = range(220).map((n) => cpi({ division: "Kind 1", group: "G", item: `Item ${n}`, inflation: String(n - 20) }));
  const states = (shift: number) => [cpi({}), ...range(30).map((n) => cpi({ state: `State ${n} And Isles`, inflation: String(n / 10 + shift) }))];
  const wpi = (level: (n: number) => number): Row[] => [
    { year: 2026, month: "November", major_group: "Wholesale Price Index", index_value: String(level(12)) }, { year: 2026, month: "November", major_group: "Food Index", index_value: "100" },
    ...range(12).map((n) => ({ year: 2026, month: "November", major_group: "Fuel & Power", group: n ? `Manufacture Of Fuel ${n}` : null, index_value: String(level(n)) })),
    ...range(310).map((n) => ({ year: 2026, month: "November", major_group: "Fuel & Power", group: "Oil", sub_group: "S", item: `Thing ${n}`, index_value: String(level(n - 100)) })),
  ];
  const raw = { cpi: [cpi({}), ...divisions(0), ...items], cpiBefore: [cpi({ inflation: "6.09" }), ...divisions(1)], areas: [cpi({ sector: "Rural", inflation: "6.74" }), cpi({ sector: "Urban", inflation: "5.46" })], states: states(0), statesBefore: states(1), wpi: wpi((n) => 100 + n), wpiYearAgo: wpi(() => 100) };
  it("gives the headline, the kinds, the extremes and the states", () => {
    const report = pricesReport(raw);
    expect(report.headline).toEqual({ all: 6.17, before: 6.09, rural: 6.74, urban: 5.46 });
    expect(report.divisions[0]).toEqual({ name: "Kind 11", now: 11, before: 12 });
    expect([report.rises.length, report.rises[0], report.falls[0]]).toEqual([15, { name: "Item 219", change: 199 }, { name: "Item 0", change: -20 }]);
    expect(report.states[0]).toEqual({ name: "State 29 and Isles", now: 2.9, before: 3.9 });
  });
  it("works out wholesale changes from the index a year before", () => {
    const { wholesale } = pricesReport(raw);
    expect([wholesale.period, wholesale.all, wholesale.groups.length]).toEqual(["2026-11-01", 12, 12]);
    expect(wholesale.groups.slice(0, 2)).toEqual([{ name: "Fuel and power", parent: null, change: 0 }, { name: "Fuel 1", parent: "Fuel and power", change: 1 }]);
    expect([wholesale.rises[0], wholesale.falls[0]]).toEqual([{ name: "Thing 309", change: 209 }, { name: "Thing 0", change: -100 }].map((x) => (x.change === -100 ? expect.objectContaining({ name: "Thing 1" }) : x)));
  });
  it("refuses half a month", () => {
    expect(() => pricesReport({ ...raw, cpi: raw.cpi.slice(0, 40) })).toThrow(/consumer items/);
    expect(() => pricesReport({ ...raw, areas: [] })).toThrow(/Rural/);
    expect(() => pricesReport({ ...raw, wpiYearAgo: [] })).toThrow(/wholesale inflation/);
  });
});

describe("industry", () => {
  const month = (name: string, shift: number): Row[] => {
    const row = (type: string, category: string, sub: string, n: number): Row => ({ year: 2026, month: name, type, category, sub_category: sub, index: "110.5", growth_rate: String(n + shift) });
    return [row("General", "General", "", 2), ...["Mining & Quarrying", "Manufacturing", "Electricity & Gas Supply"].map((c, i) => row("Sectoral", c, "", i)), ...range(16).map((n) => row("Sectoral", "Manufacturing", `Manufacture of Thing ${n}`, n)),
      ...["Primary Goods", "Capital Goods", "Intermediate Goods", "Consumer Durables", "Consumer Non-durables"].map((c, i) => row("Use-based category", c, "", i))];
  };
  it("takes the newest month, with the one before beside it", () => {
    const report = industryReport([...month("November", 0), ...month("October", 10)]);
    expect([report.period, report.general]).toEqual(["2026-11-01", { name: "All industry", now: 2, index: 110.5, before: 12 }]);
    expect(report.industries[0]).toEqual({ name: "Thing 15", now: 15, index: 110.5, before: 25 });
    expect(report.sectors.map((s) => s.name)).toEqual(["Mining and quarrying", "Manufacturing", "Electricity and gas supply"]);
    expect(report.history).toEqual([{ period: "2026-10-01", general: 12, mining: 10, manufacturing: 11, power: 12 }, { period: "2026-11-01", general: 2, mining: 0, manufacturing: 1, power: 2 }]);
    expect(() => industryReport(month("November", 0).slice(0, 8))).toThrow();
  });
});

describe("jobs", () => {
  const survey = (base: number): Row[] => MONTHS.slice(3, 11).flatMap((month, m) => ["15 years and above", "15-29 years"].flatMap((AgeGroup) => ["person", "male", "female"].flatMap((gender) => ["rural", "urban", "rural + urban"].map((sector) =>
    ({ year: "2026", month, state: "All India", AgeGroup, gender, sector, value: String(base + m + (AgeGroup === "15-29 years" ? 10 : 0)) })))));
  const states = ["Apr-Jun", "Jul-Sep"].flatMap((quarter, q) => [{ year: "2026", quarter, state: "All India", value: "5" }, ...range(20).map((n) => ({ year: "2026", quarter, state: `State ${n}`, value: String(n + q) }))]);
  it("lines up every month and the newest quarter's states", () => {
    const report = jobsReport({ unemployment: survey(4), taking: survey(50), states });
    expect(report.unemployment.at(-1)).toEqual({ period: "2026-11-01", all: 11, rural: 11, urban: 11, men: 11, women: 11, young: 21 });
    expect(report.taking.at(-1)).toEqual({ period: "2026-11-01", all: 57, men: 57, women: 57 });
    expect([report.states.quarter, report.states.before, report.states.rows[0], report.states.rows.length]).toEqual(["2026-07-01", "2026-04-01", { name: "State 19", now: 20, before: 19 }, 20]);
  });
  it("leaves out a month with a group missing", () => {
    const gap = survey(4).filter((r) => !(r.month === "November" && r.sector === "urban"));
    expect(jobsReport({ unemployment: gap, taking: survey(50), states }).period).toBe("2026-10-01");
  });
});

describe("storing a report", () => {
  const data = { period: "2026-11-01", unemployment: [1], taking: [1] };
  it("takes only our own whole reports", () => {
    expect(reportRow("india-jobs", data)).toEqual({ key: "india-jobs", data, source: "mospi", as_of: "2026-11-01" });
    for (const [key, body] of [["investor:x", data], ["constructor", data], ["india-jobs", { ...data, taking: [] }], ["india-jobs", { ...data, period: "Nov" }], ["india-jobs", null]] as const) expect(reportRow(key, body)).toBeNull();
  });
});
