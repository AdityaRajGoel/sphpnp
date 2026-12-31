import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

const insert = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ insert }) } }));

import { trackCustomEvent } from "@/hooks/usePageTracking";

describe("page tracking", () => {
  beforeEach(() => {
    insert.mockClear();
    sessionStorage.clear();
    delete (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;
  });

  it("records nothing from the prerender's headless browser", () => {
    (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ = true;
    trackCustomEvent("page_view");
    expect(insert).not.toHaveBeenCalled();
  });

  it("records nothing from a search engine's renderer", () => {
    const ua = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    );
    trackCustomEvent("page_view");
    expect(insert).not.toHaveBeenCalled();
    ua.mockRestore();
  });

  it("attaches the referring host and utm tags to the session's first page view only", () => {
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.google.com/search?q=sphpnp");
    window.history.replaceState({}, "", "/ipo?utm_source=telegram&utm_medium=social");
    trackCustomEvent("page_view");
    trackCustomEvent("page_view");
    expect(insert.mock.calls[0][0].metadata).toEqual({ referrer: "google.com", utm_source: "telegram", utm_medium: "social" });
    expect(insert.mock.calls[1][0].metadata).toEqual({});
  });
});

describe("visits the server drops", () => {
  // Some robots give their name in the request and hide it from the page, so the check above misses them.
  const read = (file: string) => readFileSync(`infra/vps/nginx/${file}`, "utf8");
  const block = /map "[^"]+" \$sphpnp_uncounted_visit \{([\s\S]*?)\n\}/.exec(read("rate-limits.conf"))?.[1] ?? "";
  const rules = [...block.matchAll(/"~(\*?)([^"]+)"\s+1;/g)].map((m) => new RegExp(m[2], m[1] ? "i" : ""));
  const dropped = (agent: string, country = "US", request = "POST /rest/v1/page_analytics") => rules.some((r) => r.test(`${request}|${country}|${agent}`));
  const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
  const NEXUS = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.107 Mobile Safari/537.36";

  it("are those of robots, named or behind the proxy pool", () => {
    expect(dropped("Mozilla/5.0 (compatible; ExaSearchBot/1.0; crawler)", "IN")).toBe(true);
    expect(dropped(`${NEXUS} (compatible; GoogleOther)`)).toBe(true);
    expect(dropped("Mozilla/5.0 (Macintosh) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot")).toBe(true);
    expect(dropped(LINUX)).toBe(true);
  });
  it("are never a reader's, or any other request", () => {
    expect(dropped(NEXUS, "IN")).toBe(false);
    expect(dropped(LINUX, "IN")).toBe(false);
    expect(dropped("Mozilla/5.0 (Linux; Android 14; CUBOT X70) Chrome/150.0.0.0 Mobile Safari/537.36", "IN")).toBe(false);
    expect(dropped("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36")).toBe(false);
    expect(dropped(LINUX, "US", "GET /rest/v1/stock_profiles")).toBe(false);
  });
  it("are dropped on both addresses the site sends data to", () => {
    for (const site of ["sphpnp-com.conf", "sphpnp.conf"]) expect(read(site)).toContain("if ($sphpnp_uncounted_visit) { return 201; }");
  });
});
