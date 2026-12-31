import { describe, expect, it } from "vitest";
import { jodiUrls, oilByCountry, scanJodi } from "../../supabase/functions/_shared/oil-countries";

const HEADER = "REF_AREA,TIME_PERIOD,ENERGY_PRODUCT,FLOW_BREAKDOWN,UNIT_MEASURE,OBS_VALUE,ASSESSMENT_CODE";
const line = (area: string, month: string, flow: string, value: string, unit = "KBD", product = "CRUDEOIL") => `${area},${month},${product},${flow},${unit},${value},1`;
const csv = (...lines: string[]) => [HEADER, ...lines].join("\r\n");

const previous = csv(
  line("IN", "2025-03", "INDPROD", "560.5"),
  line("IN", "2025-03", "TOTIMPSB", "4800"),
  line("US", "2025-10", "INDPROD", "13500"),
  line("US", "2025-10", "CLOSTLV", "820000", "KBBL"),
  line("RU", "2025-02", "INDPROD", "9100"),
  line("VE", "2025-05", "INDPROD", "900"),
);
const current = csv(
  line("IN", "2026-03", "INDPROD", "541.0968"),
  line("IN", "2026-03", "TOTIMPSB", "4900"),
  line("IN", "2026-03", "CLOSTLV", "x"),
  line("IN", "2026-04", "INDPROD", "-"),
  line("IN", "2026-03", "INDPROD", "9999", "KBBL"),
  line("IN", "2026-03", "INDPROD", "9999", "KBD", "TOTCRUDE"),
  line("IN", "2026-03", "STOCKCH", "5"),
  line("US", "2026-10", "INDPROD", "13761.4839"),
  line("US", "2026-10", "CLOSTLV", "830000", "KBBL"),
  line("US", "2026-10", "CLOSTLV", "x", "KBD"),
);

describe("the JODI oil file", () => {
  const oil = oilByCountry([...scanJodi(previous), ...scanJodi(current)]);
  const of = (code: string) => oil.countries.find((c) => c.code === code);

  it("shows each country's newest month with figures, and the same month a year before", () => {
    expect(oil.month).toBe("2026-10");
    expect(of("IN")).toMatchObject({ name: "India", month: "2026-03", now: { produced: 541.1, imported: 4900, stocks: null }, yearAgo: { produced: 560.5, imported: 4800 } });
    expect(of("US")).toMatchObject({ month: "2026-10", now: { produced: 13761.5, stocks: 830000 }, yearAgo: { produced: 13500, stocks: 820000 } });
  });
  it("counts stocks in barrels, not barrels a day", () => {
    expect(of("IN")?.now.stocks).toBeNull();
  });
  it("leaves out a country more than 12 months behind the newest", () => {
    expect(of("RU")).toBeUndefined();
    expect(of("VE")).toBeUndefined();
  });
  it("orders by output", () => {
    expect(oil.countries.map((c) => c.code)).toEqual(["US", "IN"]);
  });
  it("fails loudly when the file is not the one we know", () => {
    expect(() => scanJodi("<html>moved</html>")).toThrow(/JODI/);
    expect(() => scanJodi(HEADER.replace("OBS_VALUE", "VALUE"))).toThrow(/JODI/);
    expect(() => scanJodi(csv(line("IN", "Mar 2026", "INDPROD", "1")))).toThrow(/no crude oil/);
    expect(() => scanJodi(csv(line("IN", "2026-03", "INDPROD", "n.a.")))).toThrow(/n\.a\./);
    expect(() => oilByCountry([])).toThrow();
  });
  it("asks for the year file under the name the year has", () => {
    expect(jodiUrls(2025, false)[0]).toMatch(/primary\/2025\.csv$/);
    expect(jodiUrls(2026, true)).toEqual(["https://www.jodidata.org/_resources/files/downloads/oil-data/annual-csv/primary/primaryyear2026.csv"]);
  });
});
