import { describe, expect, it } from "vitest";
import { acceptsSourceA, shapeRow, sitemapCompanyUrls } from "../../scripts/lib/unlisted-local.mts";
import { dollarQuote, sqlString, upsertStatement } from "../../scripts/lib/unlisted-sql.mjs";

describe("source A url filtering", () => {
  it("keeps company pages and drops other paths, queries and hosts", () => {
    const xml = `<urlset>
      <loc>https://www.incredunlisted.com/ABC/some-company</loc>
      <loc>https://www.incredunlisted.com/ABC/some-company</loc>
      <loc>https://www.incredunlisted.com/blog</loc>
      <loc>https://www.incredunlisted.com/ABC/x?_rsc=1</loc>
      <loc>https://example.com/ABC/other</loc></urlset>`;
    expect(sitemapCompanyUrls(xml)).toEqual(["https://www.incredunlisted.com/ABC/some-company"]);
    expect(acceptsSourceA(new URL("https://www.incredunlisted.com/a/b/c"))).toBe(false);
  });
});

describe("row shaping", () => {
  it("builds the upsert row, or null for an unparsed page", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const row = shapeRow("https://x/ABC/acme", { name: "Acme Ltd", isin: "INE000A01010", profile: {} as never }, now);
    expect(row).toMatchObject({ page_url: "https://x/ABC/acme", source: "a", isin: "INE000A01010", fetched_at: now.toISOString() });
    expect(row?.name_key).toBeTruthy();
    expect(shapeRow("https://x/ABC/acme", null)).toBeNull();
  });
});

describe("sql escaping", () => {
  it("doubles single quotes", () => {
    expect(sqlString("O'Neil")).toBe("'O''Neil'");
  });
  it("picks a dollar-quote tag absent from text containing $$", () => {
    const text = `it's $$ money $q1$`;
    const q = dollarQuote(text);
    const tag = q.slice(0, q.indexOf("$", 1) + 1);
    expect(q).toBe(`${tag}${text}${tag}`);
    expect(text.includes(tag)).toBe(false);
  });
  it("builds an upsert with jsonb cast and conflict clause", () => {
    const sql = upsertStatement({ page_url: "https://x/a'b", source: "a", isin: null, name_key: "acme", profile: { t: "a'$$b" }, fetched_at: "2026-01-01T00:00:00Z" });
    expect(sql).toContain("'https://x/a''b'");
    expect(sql).toContain("::jsonb");
    expect(sql).toContain("ON CONFLICT (page_url) DO UPDATE");
  });
});
