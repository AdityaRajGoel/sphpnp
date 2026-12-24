// Shared browser setup for the README feature shots (desktop and phone).
import { chromium } from "@playwright/test";

export async function openSite({ width, height, dpr = 1.5, mobile = false, theme = "light", keepAsk = false }) {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(([t, keep]) => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    try { localStorage.setItem("panipat_cookie_consent", "essential"); localStorage.setItem("gmp-sebi-advisory-2026-12-16", "seen"); localStorage.setItem("theme", t); } catch {}
    // Hide floating buttons (assistant launcher, WhatsApp, cookie banner) so shots stay clean.
    setInterval(() => document.querySelectorAll("body *").forEach((e) => {
      if (getComputedStyle(e).position !== "fixed") return;
      const r = e.getBoundingClientRect(), t = (e.getAttribute("aria-label") || "") + " " + (e.textContent || "").slice(0, 40);
      const corner = r.top > innerHeight - 220 && (r.left < 200 || r.right > innerWidth - 200);
      if ((r.width < 200 && r.height < 120 && corner) || (new RegExp(keep ? "whatsapp|value your privacy" : "ask ai|whatsapp|value your privacy", "i").test(t) && r.top > innerHeight - 400)) e.style.display = "none";
    }), 100);
  }, [theme, keepAsk]);
  const page = await ctx.newPage();
  return { browser, page };
}

export async function load(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  for (const nm of [/i understand/i, /essential only/i]) {
    const b = page.getByRole("button", { name: nm });
    if (await b.count()) await b.first().click({ timeout: 1500 }).catch(() => {});
  }
  await page.addStyleTag({ content: "*{animation-play-state:paused !important;transition:none !important;scroll-behavior:auto !important}" });
  await page.waitForTimeout(2500);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
}
