import { describe, expect, it } from "vitest";
import { economyFigures, periodLabel, type MonthlyPoint } from "@/lib/monthly-economy";

const point = (series: string, period: string, value: number, change_pct: number | null = null): MonthlyPoint => ({ series, period, value, change_pct });
const newest = { OECDCPI: "2026-11-01", OECDUNE: "2026-11-01", OECDCLI: "2026-11-01", OECDHPI: "2026-07-01", OECDRHP: "2026-07-01" };

describe("a country's monthly figures", () => {
  it("gives the latest figure and the one a year before", () => {
    const [cpi] = economyFigures([point("OECDCPI:USA", "2025-11-01", 2.7), point("OECDCPI:USA", "2026-11-01", 3.677), point("OECDCPI:IND", "2026-11-01", 9)], newest, "USA");
    expect(cpi).toMatchObject({ key: "cpi", latest: { period: "2026-11-01", value: 3.677 }, yearBefore: { period: "2025-11-01", value: 2.7 } });
    expect(cpi.points).toHaveLength(2);
  });
  it("hides a country more than six months behind the newest, and keeps one six behind", () => {
    expect(economyFigures([point("OECDUNE:GBR", "2026-04-01", 5)], newest, "GBR")).toEqual([]);
    expect(economyFigures([point("OECDUNE:GBR", "2026-05-01", 5)], newest, "GBR")).toHaveLength(1);
  });
  it("shows house prices as their change on a year earlier, three quarters behind at most", () => {
    const [house] = economyFigures([point("OECDHPI:IND", "2025-10-01", 160, 4), point("OECDHPI:IND", "2026-01-01", 162, null)], newest, "IND");
    expect(house).toMatchObject({ key: "hpi", latest: { period: "2025-10-01", value: 4 } });
    expect(economyFigures([point("OECDRHP:SAU", "2024-04-01", 68, 0.2)], newest, "SAU")).toEqual([]);
    expect(economyFigures([point("OECDRHP:SAU", "2025-07-01", 68, 0.2)], newest, "SAU")).toEqual([]);
  });
  it("is empty without figures", () => {
    expect(economyFigures([], {}, "ARE")).toEqual([]);
  });
  it("names the month or the quarter a figure is for", () => {
    expect(periodLabel("cpi", "2026-11-01")).toBe("Nov 2026");
    expect(periodLabel("hpi", "2026-07-01")).toBe("Jul–Sep 2026");
  });
});
