import { test, expect, type Page } from "@playwright/test";

/*
 * Issue #17: the key pages must not scroll sideways on a phone.
 *
 * Verified in a real browser on purpose — the culprits are responsive utility
 * classes, intrinsic table widths and long labels, none of which unit tests can
 * see. Each page is loaded once at 390px, scrolled through so below-the-fold
 * sections mount, then narrowed to 360px and checked again. A page passes when
 * its scroll width fits the viewport; wide tables and filter strips scroll
 * inside their own cards, so they do not count as page scroll.
 */
const PAGES = [
  { path: "/", name: "home" },
  { path: "/screener", name: "stock screener" },
  { path: "/stock/RELIANCE", name: "stock page" },
  { path: "/ipo", name: "IPO tracker" },
  { path: "/fii-dii-data", name: "FII & DII data" },
  { path: "/bulk-block-deals", name: "bulk and block deals" },
  { path: "/pricing", name: "pricing" },
  { path: "/markets/top-gainers?segment=fno", name: "top gainers with a filter" },
  { path: "/markets/delivery", name: "delivery" },
  { path: "/markets/top-gainers?period=1m", name: "top gainers over a month" },
  { path: "/markets/activity", name: "market activity" },
  { path: "/markets/returns-by-year", name: "returns by year" },
  { path: "/ipo-statistics", name: "IPO statistics" },
  { path: "/markets/industries", name: "industries compared" },
  { path: "/economy/government", name: "government finances" },
  { path: "/themes", name: "themes" },
  { path: "/themes/data-centres", name: "a theme" },
  { path: "/connections?c=TATAPOWER", name: "company connections" },
  { path: "/large-holders", name: "large holders" },
  { path: "/insider-trades", name: "insider trades" },
  { path: "/credit-ratings", name: "credit ratings" },
  { path: "/past-value-calculator", name: "past value calculator" },
  { path: "/calendar", name: "market calendar" },
  { path: "/global-markets/moves-together", name: "how markets move together" },
  { path: "/global-markets/indian-shares-abroad", name: "Indian shares abroad" },
];
const PHONE_WIDTHS = [390, 360] as const;
const PHONE_HEIGHT = 844;

async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const step = Math.floor(window.innerHeight * 0.8);
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await nextFrame();
    }
    window.scrollTo(0, 0);
    await nextFrame();
  });
}

async function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return Math.max(root.scrollWidth, document.body.scrollWidth) - window.innerWidth;
  });
}

test.beforeEach(async ({ page }) => {
  // main.tsx leaves the splash up when navigator.webdriver is true (meant for
  // prerender screenshots); hide the flag so the page underneath is measured.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await page.setViewportSize({ width: PHONE_WIDTHS[0], height: PHONE_HEIGHT });
});

for (const { path, name } of PAGES) {
  test(`${name} (${path}) has no sideways scroll at 360px or 390px`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    // The stock page has no h1 until its data arrives; wait for it where present,
    // but do not fail when a slow public API leaves the page loading — the layout
    // has to fit in that state too.
    await page.locator("h1").first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    // Live data (ticker, tables, charts) lands after first paint and reflows the page.
    await page.waitForTimeout(1500);

    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: PHONE_HEIGHT });
      await page.waitForTimeout(250);
      await scrollThrough(page);
      await page.waitForTimeout(300);
      // Guards against the resize silently not happening (e.g. a future mobile emulation change).
      expect(await page.evaluate(() => window.innerWidth)).toBe(width);
      const overflow = await sidewaysScroll(page);
      expect(overflow, `${path} scrolls sideways by ${overflow}px at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
}
