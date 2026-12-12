import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { directorKind, firstEmail, normalizeWebUrl, parseCompanyProfile, profileHash } from "../../supabase/functions/_shared/company-profile.ts";

const fixture = (n: string) => JSON.parse(readFileSync(`src/test/fixtures/company-profile/${n}`, "utf8"));
const corp = fixture("corpinfo-reliance.json");
const hdr = fixture("comheader-reliance.json");

describe("parseCompanyProfile", () => {
  const parsed = parseCompanyProfile(corp, hdr, "RELIANCE", "500325")!;

  it("reads contacts, registrar, CIN and listing facts from CorpInfoNew", () => {
    expect(parsed.profile).toMatchObject({
      symbol: "RELIANCE", bse_code: "500325", isin: "INE002A01018", website_url: "https://www.ril.com/",
      ir_email: "investor.relations@ril.com", registrar_name: "KFin Technologies Ltd", registrar_website: "https://www.kfintech.com/",
      cin: "L17110MH1973PLC019786", listing_date: "1978-01-23", market_lot: 1, secretarial_auditor: "Dr. K. R. Chandratre",
    });
    expect(parsed.profile.registered_address).toBe("Maker Chambers IV, 3rd Floor, 222 Nariman Point, Mumbai, Maharashtra, 400021");
    expect(parsed.profile.auditors.map((a) => a.name)).toEqual(["Chaturvedi & Shah LLP", "Deloitte Haskins & Sells LLP"]);
  });
  it("takes the four-level industry path from ComHeadernew", () => {
    expect(parsed.profile).toMatchObject({ sector: "Energy", industry: "Oil, Gas & Consumable Fuels", industry_group: "Petroleum Products", sub_industry: "Refineries & Marketing" });
  });
  it("keeps the board in BSE's order, joining name parts without the honorific", () => {
    expect(parsed.directors).toHaveLength(17);
    expect(parsed.directors[0]).toEqual({ position: 1, name: "Mukesh Dhirubhai Ambani", designation: "Executive Director-Chairperson related to Promoter-MD" });
    expect(parsed.directors.find((d) => d.designation === "Chief Investor Relations Officer")?.name).toBe("Hemen Modi");
  });
  it("returns null for an unknown scrip's empty tables, so a good profile is never blanked", () => {
    expect(parseCompanyProfile({ Table: [], Table1: [], Table2: [], Table3: [] }, {}, "X", "000000")).toBeNull();
    expect(parseCompanyProfile("<html>", {}, "X", "000000")).toBeNull();
  });
  it("still stores the profile when ComHeadernew is missing", () => {
    const p = parseCompanyProfile(corp, null, "RELIANCE", "500325")!;
    expect(p.profile.sector).toBeNull();
    expect(p.profile.sub_industry).toBe("Refineries & Marketing");
  });
  it("hashes identical input identically and a changed profile differently", async () => {
    const again = parseCompanyProfile(corp, hdr, "RELIANCE", "500325")!;
    expect(await profileHash(again)).toBe(await profileHash(parsed));
    const changed = { ...again, directors: again.directors.slice(1) };
    expect(await profileHash(changed)).not.toBe(await profileHash(parsed));
  });
});

describe("normalizeWebUrl", () => {
  it("adds https to a bare host", () => expect(normalizeWebUrl("www.ril.com")).toBe("https://www.ril.com/"));
  it("keeps an explicit http or https address", () => {
    expect(normalizeWebUrl("http://example.co.in/ir")).toBe("http://example.co.in/ir");
    expect(normalizeWebUrl("https://example.com")).toBe("https://example.com/");
  });
  it.each(["javascript:alert(1)", "data:text/html,x", "ftp://example.com", "file:///etc/passwd", "https://user:pw@example.com", "localhost", "not a url", "", "   ", "-", "http://exa mple.com"])(
    "rejects %j", (raw) => expect(normalizeWebUrl(raw)).toBeNull());
  it("rejects non-strings", () => expect(normalizeWebUrl(null)).toBeNull());
});

describe("firstEmail", () => {
  it("takes the first valid address and lower-cases it", () => expect(firstEmail("Foo@X.com, bar@x.com")).toBe("foo@x.com"));
  it("returns null for junk", () => expect(firstEmail("n.a.")).toBeNull());
});

describe("directorKind", () => {
  it.each([
    ["Non-Executive - Independent Director", "independent"],
    ["Non-Executive - Non Independent Director", "non-executive"],
    ["Executive Director", "executive"],
    ["Executive Director-Chairperson related to Promoter-MD", "executive"],
    ["Managing Director & CEO", "executive"],
    ["Chief Executive Officer", "officer"],
    ["Chief Financial Officer", "officer"],
    ["Company Secretary & Compliance Officer", "officer"],
    ["Nominee Director", "director"],
  ])("%s -> %s", (d, kind) => expect(directorKind(d)).toBe(kind));
});
