import { AP_DISCLOSURE } from "@/config/brand";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Footer from "@/components/Footer";

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Footer />
    </MemoryRouter>,
  );

const ctaBand = () => screen.queryByRole("heading", { name: "Open an account through our Panipat office" });

afterEach(cleanup);

describe("Footer CTA band", () => {
  it("shows on ordinary pages", () => {
    renderAt("/screener");
    expect(ctaBand()).not.toBeNull();
  });

  it("is hidden on the home page, which closes with its own call", () => {
    renderAt("/");
    expect(ctaBand()).toBeNull();
  });

  it.each(["/open-account", "/contact"])("is hidden on %s, where it would link to the same page", (path) => {
    renderAt(path);
    expect(ctaBand()).toBeNull();
  });

  it("lists Investor Corner once, the broker's charter only when configured, and no raw sitemap", () => {
    renderAt("/");
    expect(screen.getAllByRole("link", { name: /Investor Corner/ })).toHaveLength(1);
    expect(screen.queryAllByRole("link", { name: /Investor Charter/ })).toHaveLength(AP_DISCLOSURE.brokerInvestorCharterUrl ? 1 : 0);
    expect(screen.queryByRole("link", { name: /Sitemap/ })).toBeNull();
  });
});

const linksUnder = (heading: RegExp) => {
  const column = screen.getByRole("heading", { name: heading }).parentElement!;
  return [...column.querySelectorAll("li a")].map((a) => a.textContent?.trim());
};

describe("Footer link groups", () => {
  it("keeps markets apart from research and tools, so no column runs far past the others", () => {
    renderAt("/");
    expect(linksUnder(/^Markets/)).toContain("Mutual Funds");
    expect(linksUnder(/^Research & Tools/)).toContain("Stock Screener");
    for (const heading of [/^Invest/, /^Markets/, /^Research & Tools/, /^Company/, /^Important Links/]) {
      expect(linksUnder(heading).length).toBeLessThanOrEqual(12);
    }
  });

  it("lists the phone numbers and the e-mail addresses as two groups", () => {
    renderAt("/");
    const phones = screen.getByRole("list", { name: "Phone numbers" });
    const emails = screen.getByRole("list", { name: "E-mail addresses" });
    expect([...phones.querySelectorAll("a")].every((a) => a.getAttribute("href")?.startsWith("tel:"))).toBe(true);
    expect([...emails.querySelectorAll("a")].every((a) => a.getAttribute("href")?.startsWith("mailto:"))).toBe(true);
  });
});

describe("Footer listing badge", () => {
  it("links to the site's own page on Startup Fame, with one badge for each theme", () => {
    renderAt("/");
    const badges = screen.getAllByRole("img", { name: "Rajat Finance - Featured on Startup Fame" });
    expect(badges.map((b) => [b.getAttribute("src"), b.className])).toEqual([
      ["https://startupfa.me/badges/featured-badge.webp", "dark:hidden"],
      ["https://startupfa.me/badge?t=classic&theme=dark", "hidden dark:block"],
    ]);
    for (const badge of badges) {
      expect(badge.closest("a")?.getAttribute("href")).toBe("https://startupfa.me/s/rajat-finance?utm_source=www.sphpnp.com");
      // A fixed size, so nothing moves when it loads; lazy, so the hidden one is never fetched.
      expect([badge.getAttribute("width"), badge.getAttribute("height"), badge.getAttribute("loading")]).toEqual(["171", "54", "lazy"]);
    }
  });
});
