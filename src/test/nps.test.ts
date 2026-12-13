import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { classifyNpsScheme, parseNpsNavFile, pfmShortName } from "../../supabase/functions/_shared/nps";
import { npsDisplayName } from "@/lib/nps";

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
