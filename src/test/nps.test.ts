import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { classifyNpsScheme, navsFromChart, parseNpsNavFile, pfmCodeOf, pfmShortName } from "../../supabase/functions/_shared/nps";
import { npsDescription, npsDisplayName, npsFunds, npsTitle, sameScheme, type NpsScheme } from "@/lib/nps";
import { npsFrom, renderNpsPage } from "../../scripts/lib/nps-routes.mjs";

const FILE = [
  "ID\tDATE OF NAV\tPFM NAME\tSCHEME ID\tSCHEME NAME\tNAV VALUE",
  "1\t2026-12-11\tSBI Pension Funds Pvt. Ltd.\tSM001001\tSBI PENSION FUND SCHEME - CENTRAL GOVT\t51.7386",
  "2\t2026-12-11\tSBI Pension Funds Pvt. Ltd.\tSM001003\tSBI PENSION FUND SCHEME E - TIER I\t59.5279",
  "3\t2026-12-11\tSBI Pension Funds Pvt. Ltd.\tSM001022\tNPS TRUST A/C SBI PENSION FUND SCHEME E - TIER I GS\t59.6951",
  "4\t2026-12-11\tHDFC Pension Fund Management Limited\tSM008010\tNPS TRUST A/C HDFC PENSION FUND SCHEME G - TIER II DIRECT\t41.1608",
  "5\t2026-12-11\tbad row\tSM0\t\tnot a number",
  "",
].join("\n");

describe("parseNpsNavFile", () => {
  it("reads every scheme row and skips malformed ones", () => {
    const { rows, headerFound } = parseNpsNavFile(FILE);
    expect(headerFound).toBe(true);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toEqual({
      scheme_id: "SM001003", nav_date: "2026-12-11", pfm: "SBI Pension Funds Pvt. Ltd.",
      scheme_name: "SBI PENSION FUND SCHEME E - TIER I", nav: 59.5279,
    });
  });

  it("reports a file whose header it cannot find", () => {
    expect(parseNpsNavFile("<html>maintenance</html>")).toEqual({ rows: [], headerFound: false });
  });
});

describe("classifyNpsScheme", () => {
  const c = (name: string) => classifyNpsScheme(name);
  it("reads tier, asset class and plan from the scheme name", () => {
    expect(c("SBI PENSION FUND SCHEME E - TIER I")).toEqual({ group: "Tier I", asset_class: "E", plan: "regular" });
    expect(c("NPS TRUST A/C SBI PENSION FUND SCHEME E - TIER I GS")).toEqual({ group: "Tier I", asset_class: "E", plan: "gs" });
    expect(c("NPS TRUST A/C HDFC PENSION FUND SCHEME G - TIER II DIRECT")).toEqual({ group: "Tier II", asset_class: "G", plan: "direct" });
    expect(c("SBI PENSION FUND SCHEME A - TIER I")).toEqual({ group: "Tier I", asset_class: "A", plan: "regular" });
  });

  it("puts the government, APY and other schemes in their own groups", () => {
    expect(c("SBI PENSION FUND SCHEME - CENTRAL GOVT").group).toBe("Government");
    expect(c("SBI PENSION FUNDS PVT LTD SCHEME - CORPORATE-CG").group).toBe("Government");
    expect(c("NPS TRUST - A/C SBI PENSION FUND SCHEME - ATAL PENSION YOJANA (APY)").group).toBe("APY");
    expect(c("NPS Trust-A/C SBI Pension Fund Scheme-APY Fund Scheme").group).toBe("APY");
    expect(c("NPS TRUST A/C-SBI PENSION FUND SCHEME TAX SAVER TIER II").group).toBe("Tier II tax saver");
    expect(c("NPS TRUST - A/C SBI PENSION FUND SCHEME - NPS TIER - II COMPOSITE SCHEME").group).toBe("Tier II composite");
    expect(c("NPS TRUST A/C - SBI PENSION FUND - UPS POOL CG SCHEME").group).toBe("UPS");
    expect(c("NPS TRUST A/C-SBI PENSION FUNDS PRIVATE LIMITED- NPS LITE SCHEME - GOVT. PATTERN DIRECT")).toEqual({ group: "NPS Lite", asset_class: null, plan: "direct" });
    expect(c("NPS TRUST - A/C SBI PENSION FUNDS - NPS VATSALYA SCHEME POP")).toEqual({ group: "NPS Vatsalya", asset_class: null, plan: "regular" });
    expect(c("SBIPF NPS AKSHAY DHARA RETIREMENT YOJANA – HAPPY RETIREMENT PLAN - DIRECT")).toEqual({ group: "Multiple scheme framework", asset_class: null, plan: "direct" });
  });
});

describe("pfmShortName", () => {
  it("shortens the fund manager's legal name", () => {
    expect(pfmShortName("Aditya Birla Sunlife Pension Fund management Limited")).toBe("Aditya Birla Sun Life");
    expect(pfmShortName("ICICI Pension Fund Management Limited")).toBe("ICICI Prudential");
    expect(pfmShortName("UTI Pension Fund Limited.")).toBe("UTI");
    expect(pfmShortName("Some New Pension Fund Ltd")).toBe("Some New");
  });
});

describe("npsDisplayName", () => {
  it("names the fixed schemes from their group", () => {
    expect(npsDisplayName("SBI PENSION FUND SCHEME E - TIER I", "Tier I", "E")).toBe("Scheme E, Tier I");
    expect(npsDisplayName("UTI RETIREMENT SOLUTIONS PENSION FUND SCHEME- CENTRAL GOVT", "Government")).toBe("Central Government");
    expect(npsDisplayName("TATA PENSION MANAGEMENT LIMITED TAX SAVER - TIER II", "Tier II tax saver")).toBe("Tax Saver, Tier II");
    expect(npsDisplayName("NPS Trust-A/C SBI Pension Fund Scheme-APY Fund Scheme", "APY")).toBe("APY Fund");
    expect(npsDisplayName("NPS TRUST A/C - SBI PENSION FUND - UPS POOL CG SCHEME", "UPS")).toBe("UPS Pool CG");
  });

  it("keeps a fund house's own scheme name from NPS on, without trust and plan words", () => {
    const msf = (n: string) => npsDisplayName(n, "Multiple scheme framework");
    expect(msf("SBIPF NPS AKSHAY DHARA RETIREMENT YOJANA – HAPPY RETIREMENT PLAN - POP")).toBe("NPS Akshay Dhara Retirement Yojana – Happy Retirement Plan");
    expect(msf("UTIPF NPS WEALTH BUILDER EQUITY SCHEME TIER II - DIRECT")).toBe("NPS Wealth Builder Equity Scheme Tier II");
    expect(msf("NPS TRUST - A/C HDFC NPS SANCHAY SCHEME POP")).toBe("NPS Sanchay Scheme");
    expect(msf("LIC PFL NPS GROWTH PLUS - POP")).toBe("NPS Growth Plus");
    expect(msf("NPS TRUST A/C - Axis NPS Swasthya Scheme")).toBe("NPS Swasthya Scheme");
  });
});

describe("NPS Trust chart history", () => {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

  it("maps a scheme id to its fund manager's code", () => {
    expect(pfmCodeOf("SM008010")).toBe("PFM008");
    expect(pfmCodeOf("SM013001")).toBe("PFM013");
  });

  it("rebuilds NAVs from the cumulative % series, anchored on a known NAV", () => {
    // 0% at the start, +10% a year later; the known NAV on the last day is 22.
    const points = [[day("2025-01-01"), 0], [day("2025-06-01"), 5], [day("2026-01-01"), 10]];
    expect(navsFromChart(points, "2026-01-01", 22)).toEqual([
      { nav_date: "2025-01-01", nav: 20 },
      { nav_date: "2025-06-01", nav: 21 },
    ]);
  });

  it("returns nothing when the anchor date is missing or the payload is malformed", () => {
    expect(navsFromChart([[day("2025-01-01"), 0]], "2026-01-01", 22)).toEqual([]);
    expect(navsFromChart({ nope: 1 }, "2026-01-01", 22)).toEqual([]);
    expect(navsFromChart([[day("2025-01-01"), "x"], [day("2026-01-01"), 10]], "2026-01-01", 22)).toEqual([]);
  });
});

const scheme = (over: Partial<NpsScheme>): NpsScheme => ({
  scheme_id: "SM008001", scheme_name: "HDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME E - TIER I", pfm: "HDFC Pension Fund Management Limited", pfm_short: "HDFC", scheme_group: "Tier I", asset_class: "E", plan: "regular",
  nav_date: "2026-12-24", nav: 52.1234, history_from: "2016-12-09", ret_1d: 0.1, ret_1m: 1, ret_3m: 2, ret_6m: 3, ret_1y: 4, ret_3y: 12, ret_5y: 13.5, ...over,
});

describe("npsFunds: one page for a scheme and its plans", () => {
  const rows = [
    scheme({ scheme_id: "SM008018", plan: "direct" }), scheme({}), scheme({ scheme_id: "SM008015", plan: "gs" }),
    scheme({ scheme_id: "SM001003", pfm_short: "SBI", pfm: "SBI Pension Funds" }), scheme({ scheme_id: "SM008004", scheme_group: "Tier II" }),
  ];
  it("puts the plans of a scheme together, the PoP one first, at a readable address", () => {
    const funds = npsFunds(rows);
    expect(funds.map((f) => f.slug)).toEqual(["hdfc-nps-scheme-e-tier-1", "hdfc-nps-scheme-e-tier-2", "sbi-nps-scheme-e-tier-1"]);
    expect(funds[0].name).toBe("HDFC NPS Scheme E, Tier I");
    expect(funds[0].plans.map((p) => p.plan)).toEqual(["regular", "direct", "gs"]);
  });
  it("finds the same scheme at the other managers, not the other tier", () => {
    const funds = npsFunds(rows);
    expect(sameScheme(funds, funds[0]).map((f) => f.manager)).toEqual(["HDFC", "SBI"]);
  });
  it("does not say NPS twice, and drops the stray line break typed into one name", () => {
    const [fund] = npsFunds([scheme({ pfm_short: "SBI", scheme_group: "Multiple scheme framework", asset_class: null, scheme_name: "NPS TRUST - A/C SBI NPS Swasthya Scheme\\n" })]);
    expect(fund.name).toBe("SBI NPS Swasthya Scheme");
    expect(fund.slug).toBe("sbi-nps-swasthya-scheme");
  });
  it("says a discontinued scheme is closed instead of quoting it as current", () => {
    const [fund] = npsFunds([scheme({ asset_class: "A", nav: 23.586, nav_date: "2026-01-16" })]);
    expect(fund.closed).toBe(true);
    expect(npsDescription(fund)).toContain("was discontinued on 16 Jan 2026. Its last NAV was ₹23.5860");
  });
  it("keeps titles and descriptions inside what a search result shows", () => {
    const [fund] = npsFunds([scheme({ pfm_short: "Aditya Birla Sun Life", scheme_group: "Multiple scheme framework", asset_class: null, scheme_name: "ABSLPF NPS SECURE RETIREMENT EQUITY FUND - POP" })]);
    expect(npsTitle(fund).length).toBeLessThanOrEqual(60);
    expect(npsDescription(fund).length).toBeLessThanOrEqual(160);
  });
});

describe("the saved NPS pages", () => {
  it("writes a head and the figures without a browser", () => {
    const shell = "<html><head><title>x</title><meta name=\"description\" content=\"x\" /></head><body><noscript>x</noscript><div id=\"root\"></div></body></html>";
    const [fund] = npsFrom([{ ...scheme({}), nav: "52.1234", ret_5y: "13.5" }]);
    const html = renderNpsPage(shell, fund);
    expect(html).toContain("HDFC NPS Scheme E, Tier I: NAV and Returns");
    expect(html).toContain("+13.50% a year over five years");
  });
});
