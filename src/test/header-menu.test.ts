import { describe, it, expect } from "vitest";
import { activeSection, megaMenuItems, menuLinks } from "@/components/header/megaMenuData";

describe("header menu", () => {
  it("underlines the section a page belongs to, deep pages included", () => {
    expect(activeSection("/ipo")).toBe("IPO");
    expect(activeSection("/ipo/acme-ltd")).toBe("IPO");
    expect(activeSection("/ipo-pipeline")).toBe("Markets");
    expect(activeSection("/ipo-statistics")).toBe("IPO");
    expect(activeSection("/stock/RELIANCE")).toBe("Markets");
    // Services lists mutual funds too, but the pages are research.
    expect(["/mutual-funds", "/mutual-funds/hdfc-flexi-cap-fund", "/bonds/gold", "/etfs", "/nps"].map((p) => activeSection(p))).toEqual(Array(5).fill("Markets"));
    expect(activeSection("/indices/nifty-50")).toBe("Markets");
    expect(activeSection("/learn/what-is-a-demat-account")).toBe("Learn");
    expect(activeSection("/brokerage-calculator")).toBe("Tools");
    expect(activeSection("/apps")).toBe("Tools");
    expect(activeSection("/pricing")).toBe("Services");
    expect(activeSection("/team")).toBe("About");
    expect(activeSection("/contact")).toBe("Contact");
    // Services links to investing abroad, but the page is one of Global's.
    for (const page of ["/global-markets", "/global-markets/invest", "/global-markets/japan/movers", "/global-markets/us/apple"]) expect(activeSection(page)).toBe("Global");
    expect(activeSection("/")).toBeNull();
  });

  it("has no top-level Apps item and no external SPAN calculator link", () => {
    expect(megaMenuItems.map((i) => i.label)).not.toContain("Apps");
    expect(megaMenuItems.flatMap(menuLinks).some((l) => l.href.includes("calculator#!/span"))).toBe(false);
  });

  it("reaches every page a visitor can use from the menu", () => {
    const hrefs = new Set([...megaMenuItems.map((i) => i.href), ...megaMenuItems.flatMap(menuLinks).map((l) => l.href.split("#")[0])]);
    for (const page of ["/services", "/pricing", "/open-account", "/unlisted-space", "/products", "/depository-services", "/market-pulse", "/indices",
      "/reports", "/screener", "/compare", "/52-week-tracker", "/fno", "/ipo", "/ipo-pipeline", "/brokerage-calculator", "/margin-calculator",
      "/sip-calculator", "/watchlist", "/portfolio", "/holidays", "/apps", "/learn", "/help", "/about", "/team",
      "/careers", "/investor-corner", "/contact", "/fund-transfer", "/downloads"]) expect(hrefs.has(page), page).toBe(true);
  });

  it("keeps every dropdown column short enough to fit under the header", () => {
    for (const item of megaMenuItems) {
      for (const g of item.groups ?? []) expect(g.items.length, `${item.label} > ${g.title}`).toBeLessThanOrEqual(8);
    }
  });
});
