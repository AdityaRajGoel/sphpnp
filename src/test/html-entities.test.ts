import { describe, expect, it } from "vitest";
import { decodeEntities, stripTags } from "../../supabase/functions/_shared/html-entities";

describe("decodeEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeEntities("Tata &amp; Sons &#8211; &#x27;A&#39; &quot;B&quot;&nbsp;&lt;C&gt;")).toBe("Tata & Sons – 'A' \"B\" <C>");
  });
  it("decodes once, so an escaped entity stays an entity", () => {
    expect(decodeEntities("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
  });
  it("leaves unknown names and impossible code points alone or empty", () => {
    expect(decodeEntities("&bogus; &#0; &#x110000;")).toBe("&bogus;  ");
  });
});

describe("stripTags", () => {
  it("removes tags and keeps their text", () => {
    expect(stripTags("171<sup>st</sup> meeting <b class=\"x\">now</b>")).toBe("171st meeting now");
  });
  it("keeps a bare less-than sign", () => {
    expect(stripTags("repo < 5% and > 4%")).toBe("repo < 5% and > 4%");
  });
});
