import { test, expect } from "@playwright/test";

// The desktop menu appears at 1280px. Its widest form has to fit there: either language, a saved
// watchlist (which adds a star), and a scrollbar that takes its own room, as on Windows.

const DESKTOP = 1280;
const SCROLLBAR = 17;

for (const lang of ["en", "hi"]) {
  test(`the header fits where the desktop menu appears (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: DESKTOP, height: 800 });
    await page.addInitScript((code) => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      localStorage.setItem("sph-lang", code);
      localStorage.setItem("panipat_watchlist", JSON.stringify([{ symbol: "TCS", name: "TCS", addedAt: 1 }]));
    }, lang);
    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await page.addStyleTag({ content: `html { width: ${DESKTOP - SCROLLBAR}px }` });

    // By structure: the Hindi site translates the labels as well.
    const nav = page.locator("header nav:has([aria-controls='nav-panel'])");
    await expect(nav).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${lang}`));
    await expect(page.getByRole("banner").locator("a[href='/watchlist']").first()).toBeVisible();
    const right = () => page.getByRole("banner").locator("a, button").evaluateAll((all) => Math.max(...all.filter((e) => (e as HTMLElement).offsetWidth > 1).map((e) => e.getBoundingClientRect().right)));
    await expect.poll(right).toBeLessThanOrEqual(DESKTOP - SCROLLBAR);

    await page.setViewportSize({ width: DESKTOP - 1, height: 800 });
    await expect(nav).toBeHidden();
    await expect(page.locator("header [aria-controls='mobile-menu']")).toBeVisible();
  });
}
