import { describe, it, expect } from "vitest";
import { escapeHtml, liteStockTitle, priceFact, renderLiteStockPage } from "../../scripts/lib/lite-stock-page.mjs";

const shell = `<html><head>\n<title>Best Stock Broker in Panipat | Rajat Finance</title>\n</head><body><div id="root"><noscript><h1>Home</h1></noscript></div></body></html>`;
const base = { symbol: "KARAMTARA", name: "Karamtara Engineering Limited", board: "main", close: 123.5, prevClose: 120, date: "2026-12-10" };

describe("renderLiteStockPage", () => {
  it("gives the page an indexable head with price, canonical and no noindex", () => {
    const html = renderLiteStockPage(shell, base);
    expect(html).toContain("<title>Karamtara Engineering Limited (KARAMTARA) share price</title>");
    expect(html).toContain('<link rel="canonical" href="https://www.sphpnp.com/stock/KARAMTARA" />');
    expect(html).toContain("closed at ₹123.50 on 10 Dec 2026, +2.92% on the day");
    expect(html).toContain("<h1>Karamtara Engineering Limited (KARAMTARA) share price</h1>");
    expect(html).not.toMatch(/noindex/i);
    expect(html).not.toContain("Best Stock Broker");
  });

  it("escapes & < > \" in company names", () => {
    const html = renderLiteStockPage(shell, { ...base, symbol: "M&M", name: 'A&B <Co> "Ltd"' });
    expect(html).toContain("A&amp;B &lt;Co&gt; &quot;Ltd&quot;");
    expect(html).toContain("https://www.sphpnp.com/stock/M%26M");
    expect(html).not.toContain("<Co>");
  });

  it("omits the price sentence rather than inventing one", () => {
    const html = renderLiteStockPage(shell, { ...base, close: null, prevClose: null, date: null });
    expect(html).not.toContain("closed at");
    expect(html).toContain("share price, 52-week range");
  });

  it("drops the change when there is no previous close", () => {
    expect(priceFact({ close: 10, prevClose: null, date: "2026-12-10" })).toBe("closed at ₹10.00 on 10 Dec 2026");
    expect(priceFact({ close: 0, prevClose: 1, date: "2026-12-10" })).toBeNull();
  });

  it("fails loudly if the shell cannot be templated", () => {
    expect(() => renderLiteStockPage("<html></html>", base)).toThrow(/Could not template/);
  });
});

describe("liteStockTitle", () => {
  it("keeps long names within 60 characters, ticker and brand intact", () => {
    const t = liteStockTitle("Caliber Mining and Logistics Limited Of India Extra", "CALIBER");
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.endsWith("(CALIBER) share price")).toBe(true);
    expect(t).toContain("…");
  });
  it("keeps the brand when it fits", () => expect(liteStockTitle("Acme Ltd", "ACME")).toBe("Acme Ltd (ACME) share price | Rajat Finance"));
  it("falls back to the symbol without a name", () => {
    expect(liteStockTitle("", "XYZ")).toBe("XYZ share price | Rajat Finance");
  });
  it("escapes", () => expect(escapeHtml(`&<>"`)).toBe("&amp;&lt;&gt;&quot;"));
});
