import { describe, expect, it } from "vitest";
import { parseMining } from "../../scripts/lib/world-mining.mjs";
import mining from "@/data/world-mining.json";

const head = "MCS chapter,Section,Commodity,Country,Statistics,Statistics_detail,Unit,Year,Value,Notes,Is critical mineral 2025,Other notes";
const row = (country: string, statistic: string, detail: string, year: string, value: string) => `GOLD,World Mine Production and Reserves:,Gold,${country},${statistic},${detail},metric tons,${year},"${value}",,No,`;

describe("the geological survey's table", () => {
  it("ranks countries by mine output and keeps a withheld figure as unknown and drops a country with none", () => {
    const { year, metals } = parseMining([head,
      row("Australia", "Production", "Mine production", "2024", "284"), row("Australia", "Production", "Mine production", "2025", "280"), row("Australia", "Reserves", "Reserves", "2025", "13,000"),
      row("China", "Production", "Mine production", "2024", "377"), row("China", "Production", "Mine production", "2025", "380"), row("China", "Reserves", "Reserves", "2025", "NA"),
      row("United States", "Production", "Mine production", "2025", "W"), row("Congo (Kinshasa)", "Production", "Mine production", "2025", "10"),
      row("Japan", "Production", "Mine production", "2025", "—"),
      row("Other countries", "Production", "Mine production", "2025", "1,000"), row("World total", "Production", "Mine production: rounded", "2025", "3,300"), row("World total", "Production", "Mine production: rounded", "2024", "3,280"), row("World total", "Reserves", "Reserves: rounded", "2025", "66,000"),
    ].join("\n"));
    expect(year).toBe(2025);
    expect(metals).toHaveLength(1);
    expect(metals[0].world).toEqual({ now: 3300, before: 3280, reserves: 66000 });
    expect(metals[0].countries).toEqual([
      { name: "China", now: 380, before: 377, reserves: null }, { name: "Australia", now: 280, before: 284, reserves: 13000 },
      { name: "DR Congo", now: 10, before: null, reserves: null }, { name: "United States", now: null, before: null, reserves: null },
    ]);
  });
  it("refuses a file without the metals", () => expect(() => parseMining(head)).toThrow());
  it("the stored file covers every metal the site has a page for", () => {
    const symbols = mining.metals.map((m) => m.symbol).filter(Boolean);
    expect(symbols).toEqual(expect.arrayContaining(["GC=F", "SI=F", "PL=F", "PA=F", "HG=F", "ALI=F"]));
    for (const m of mining.metals) {
      const listed = (m.countries as { now: number | null }[]).reduce((sum, c) => sum + (c.now ?? 0), 0);
      expect(listed, m.slug).toBeGreaterThan(0);
      expect(listed, m.slug).toBeLessThanOrEqual(m.world.now * 1.06);
    }
  });
});
