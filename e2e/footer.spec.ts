import { test, expect } from "@playwright/test";

/*
 * At the very end of a page the floating buttons (Ask AI, WhatsApp, the phone menu) sat on top of the
 * footer: Ask AI hid the start of the copyright line and WhatsApp hid the back-to-top button (29 Dec 2026).
 * Only a real browser knows where they land.
 */
const SCREENS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "tablet", width: 820, height: 1100 },
  { name: "phone", width: 360, height: 800 },
];

for (const { name, width, height } of SCREENS) {
  test(`nothing covers the end of the footer on a ${name}`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      localStorage.setItem("panipat_cookie_consent", "essential");
      localStorage.setItem("parasram_popup_shown_date", new Date().toDateString());
    });
    await page.setViewportSize({ width, height });
    await page.goto("/pricing");
    const copyright = page.locator("footer p", { hasText: "all rights reserved" });
    await expect(copyright).toBeVisible();
    // The floating buttons a screen of this width has; without them the check below proves nothing.
    if (width >= 768) await expect(page.getByLabel("Chat with us on WhatsApp")).toBeVisible({ timeout: 15000 });
    if (width >= 1024) await expect(page.getByLabel(/^Ask AI/).first()).toBeVisible({ timeout: 15000 });

    const covered = async () =>
      page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const p = [...document.querySelectorAll("footer p")].find((e) => e.textContent?.includes("all rights reserved"));
        const top = document.querySelector("footer [aria-label='Scroll to top']");
        const hidden: string[] = [];
        const end = document.querySelector("footer")!.getBoundingClientRect().bottom;
        if (end - window.innerHeight > 1) return ["not at the end yet"];
        for (const el of [p, top]) {
          if (!el) return ["missing"];
          // The words themselves for the paragraph, the whole circle for the button.
          const range = document.createRange();
          range.selectNodeContents(el);
          for (const r of el === p ? [...range.getClientRects()] : [el.getBoundingClientRect()]) {
            for (const x of [r.left + 3, r.left + r.width / 2, r.right - 3]) {
              for (const y of [r.top + 3, r.top + r.height / 2, r.bottom - 3]) {
                const at = document.elementFromPoint(x, y);
                // Corners of the round button lie outside it, on the footer behind.
                if (!at || (!el.contains(at) && !at.contains(el))) hidden.push(`${el.tagName} under ${at?.tagName ?? "nothing"}`);
              }
            }
          }
        }
        return [...new Set(hidden)];
      });
    await expect.poll(covered, { timeout: 6000 }).toEqual([]);
  });
}
