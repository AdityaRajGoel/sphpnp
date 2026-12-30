import { describe, expect, it } from "vitest";
import { joinCpi, monthlyUrls, parseHouse, parseMonthly } from "../../supabase/functions/_shared/oecd-monthly";

const CPI = "DATAFLOW,REF_AREA,FREQ,METHODOLOGY,MEASURE,UNIT_MEASURE,TIME_PERIOD,OBS_VALUE,OBS_STATUS";
const row = (area: string, period: string, value: string, method = "N") => `X,${area},M,${method},CPI,PA,${period},${value},A`;
const csv = (...lines: string[]) => [CPI, ...lines].join("\n");
const months = (area: string, year: number, count: number, value: number) =>
  Array.from({ length: count }, (_, i) => row(area, `${year + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, String(value)));
const read = (...lines: string[]) => parseMonthly(csv(...lines), ["SWE", "USA", "EMU", "SAU"]);

describe("monthly figures", () => {
  it("reads national-method months under our codes, and only for countries asked for", () => {
    expect(read(row("EA", "2026-11", "3.7"), row("EA", "2026-11", "3.9", "HICP"), row("ARG", "2026-11", "31"), row("USA", "2026-11", ""), row("SWE", "2026-10", "1.86543")))
      .toEqual([{ series: "OECDCPI:EMU", period: "2026-11-01", value: 3.7, change_pct: null }, { series: "OECDCPI:SWE", period: "2026-10-01", value: 1.865, change_pct: null }]);
  });
  it("names unemployment and the leading indicator, which have no method column", () => {
    const head = "DATAFLOW,REF_AREA,MEASURE,TIME_PERIOD,OBS_VALUE";
    expect(parseMonthly([head, "X,USA,UNE_LF_M,2026-11,4", "X,IND,LI,2026-11,102.111", "X,USA,OTHER,2026-11,1"].join("\r\n"), ["USA", "IND"]).map((r) => r.series)).toEqual(["OECDCLI:IND", "OECDUNE:USA"]);
    expect(parseMonthly("<html>", ["USA"])).toEqual([]);
  });
  it("turns a house price index into quarters with the change on a year earlier", () => {
    const head = "DATAFLOW,REF_AREA,FREQ,MEASURE,UNIT_MEASURE,TIME_PERIOD,OBS_VALUE";
    const rows = parseHouse([head, "X,IND,Q,HPI,IX,2026-Q1,110", "X,IND,Q,HPI,IX,2025-Q1,100", "X,IND,Q,RHP,IX,2026-Q1,99"].join("\n"), ["IND"]);
    expect(rows).toEqual([
      { series: "OECDHPI:IND", period: "2025-01-01", value: 100, change_pct: null },
      { series: "OECDHPI:IND", period: "2026-01-01", value: 110, change_pct: 10 },
      { series: "OECDRHP:IND", period: "2026-01-01", value: 99, change_pct: null },
    ]);
  });
});

describe("the two inflation datasets", () => {
  it("takes the newer one and fills earlier months from the other where they agree", () => {
    const newer = read(...months("SWE", 2025, 23, 2));
    const older = read(...months("SWE", 2024, 24, 2));
    const joined = joinCpi([newer, older]);
    expect(joined).toHaveLength(35);
    expect(joined[0].period).toBe("2024-01-01");
    expect(joined.at(-1)?.period).toBe("2026-11-01");
  });
  it("does not fill where the two differ, or share under a year", () => {
    expect(joinCpi([read(...months("SWE", 2025, 23, 2)), read(...months("SWE", 2024, 24, 2.5))])).toHaveLength(23);
    expect(joinCpi([read(...months("SWE", 2026, 11, 2)), read(...months("SWE", 2024, 24, 2))])).toHaveLength(11);
  });
  it("leaves out a country more than six months behind, so an old dataset never stands in alone for a new one", () => {
    const only = joinCpi([[], read(...months("USA", 2025, 23, 3), ...months("SAU", 2025, 7, 2))]);
    expect(new Set(only.map((r) => r.series))).toEqual(new Set(["OECDCPI:USA"]));
    expect(joinCpi([[], []])).toEqual([]);
  });
});

describe("addresses", () => {
  const urls = monthlyUrls(["USA", "EMU", "IND"], 2026);
  it("asks the euro area under the OECD's names, and India only where its figures are used", () => {
    expect(urls.cpiNew).toContain("/USA+EA+EA20.M.N.CPI.PA._T.N.GY?startPeriod=2016-01&");
    expect(urls.unemployment).toContain("/USA+EA+EA20..._Z.Y._T.Y_GE15..M?");
    expect(urls.leading).toContain("/USA+EA+EA20+IND.M.LI...AA...H?");
    expect(urls.house).toContain("/USA+EA+EA20+IND.Q.HPI+RHP.?startPeriod=2015-Q1&");
  });
});
