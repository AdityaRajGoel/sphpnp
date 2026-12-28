import { describe, expect, it } from "vitest";
import { farmReportUrls, parseFarmSupply } from "../../supabase/functions/_shared/farm-supply";

// The shape of the department's own XML, cut down: one page of finished seasons, one of the projection.
const cells = (figures: Record<string, string>): string => Object.entries(figures).map(([name, value]) => `<m1_attribute_group attribute1="${name}"><Cell ${value ? `cell_value1="${value}" ` : ""}/></m1_attribute_group>`).join("");
const season = (n: number, name: string, regions: string): string => `<matrix${n} region_header1="${name}">${regions}</matrix${n}>`;
const region = (name: string, inside: string): string => `<m1_region_group region1="${name}">${inside}</m1_region_group>`;
const page = (id: string, title: string, inside: string): string => `<${id}><Report Name="${id}" Report_Month="December 2026" sub_report_title="${title}" sub_report_subtitle="(Million Metric Tons)">${inside}</Report></${id}>`;
const USE = "Domestic&#xD;&#xA;Total 2/", LEFT = "Ending&#xD;&#xA;Stocks";
const xml = `\uFEFF<?xml version="1.0" encoding="utf-8"?><Report Name="wasde">${[
  page("sr11", "U.S. Wheat Supply and Use  1/", season(1, "2024/25", region("World", cells({ Production: "1.00" })))),
  page("sr18", "World Wheat Supply and Use  1/", season(1, "2024/25", region("World  3/", cells({ Production: "799.00", [USE]: "807.97", [LEFT]: "260.89" })) + region("    Major Exporters  4/", cells({ Production: "300.00" })) + region("        European Union  5/", cells({ Production: "122.00" })) + region("        India", cells({ Production: "113.29", Exports: "", Imports: "3/" })) + region("        Burma", cells({ Production: "0.10" })))),
  page("sr19", "World Wheat Supply and Use  1/  (Cont'd.)", season(1, "2026/27 Proj.", region("World  3/", `<m1_month_group forecast_month1="Nov">${cells({ Production: "827.51" })}</m1_month_group><m1_month_group forecast_month1="Dec">${cells({ Production: "829.16", Exports: "1,208.46" })}</m1_month_group>`) + region("        India", `<m1_month_group forecast_month1="Dec">${cells({ Production: "118.00" })}</m1_month_group>`))),
].join("")}</Report>`;

describe("the USDA's world crop tables", () => {
  const farm = parseFarmSupply(xml, "2026-12-10")!;
  const [wheat] = farm.crops;

  it("puts both pages of a crop's table together, season by season", () => {
    expect(farm.crops).toHaveLength(1);
    expect(farm.released).toBe("2026-12-10");
    expect(wheat).toMatchObject({ slug: "wheat", unit: "million tonnes", seasons: ["2024/25", "2026/27"], flags: ["", "Proj."] });
  });
  it("takes this month's projection, not last month's beside it", () => {
    expect(wheat.world).toEqual({ production: [799, 829.16], use: [807.97, null], exports: [null, 1208.46], imports: [null, null], stocks: [260.89, null] });
  });
  it("lists countries by their newest harvest, without footnote marks, and leaves out groups of them", () => {
    expect(wheat.countries.map((c) => c.name)).toEqual(["European Union", "India", "Myanmar"]);
    expect(wheat.countries[1]).toMatchObject({ production: [113.29, 118], exports: [null, null], imports: [0, null] });
  });
  it("is null for a page that is not the file", () => expect(parseFarmSupply("<html></html>", "2026-12-10")).toBeNull());
  it("asks for this month's file, then the two before it", () => {
    expect(farmReportUrls(new Date("2026-01-05T00:00:00Z")).map((u) => u.slice(-8, -4))).toEqual(["0126", "1225", "1125"]);
  });
});
