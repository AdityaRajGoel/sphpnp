import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { isStale, mayFetchNews, relativeTime, safeHref, NEWS_FRESH_MS } from "@/lib/stock-news";

describe("isStale", () => {
  const now = Date.parse("2026-09-11T12:00:00Z");

  it("reuses a copy younger than two hours", () => {
    expect(isStale("2026-09-11T11:00:00Z", now)).toBe(false);
  });

  it("refreshes a copy two hours old, or none at all", () => {
    expect(isStale(new Date(now - NEWS_FRESH_MS).toISOString(), now)).toBe(true);
    expect(isStale(null, now)).toBe(true);
    expect(isStale("not a date", now)).toBe(true);
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-09-11T12:00:00Z");

  it("writes a story's age in the largest whole unit", () => {
    expect(relativeTime("2026-09-11T11:58:00Z", now)).toBe("2m ago");
    expect(relativeTime("2026-09-11T09:00:00Z", now)).toBe("3h ago");
    expect(relativeTime("2026-09-08T12:00:00Z", now)).toBe("3d ago");
  });
});

describe("safeHref", () => {
  it("opens https links only", () => {
    expect(safeHref("https://news.google.com/rss/articles/x")).toBe("https://news.google.com/rss/articles/x");
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("http://example.com")).toBeUndefined();
  });
});

describe("mayFetchNews", () => {
  const agent = (userAgent: string, webdriver = false) => ({ userAgent, webdriver });

  it("lets a reader's browser ask for fresh headlines", () => {
    expect(mayFetchNews(agent("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"))).toBe(true);
    // A phone brand whose name contains "bot" is not a crawler.
    expect(mayFetchNews(agent("Mozilla/5.0 (Linux; Android 11; CUBOT X50) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36"))).toBe(true);
  });

  it("gives crawlers and headless browsers the stored headlines only", () => {
    expect(mayFetchNews(agent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"))).toBe(false);
    expect(mayFetchNews(agent("Mozilla/5.0 (compatible; ExampleCrawler/1.0)"))).toBe(false);
    expect(mayFetchNews(agent("Mozilla/5.0 Chrome/143.0", true))).toBe(false);
  });
});
