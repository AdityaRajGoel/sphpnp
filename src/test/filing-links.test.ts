import { describe, expect, it } from "vitest";
import { groupMembers, groupRole } from "../../supabase/functions/_shared/filing-group";
import { companyIndex, relatedPartyLinks } from "../../supabase/functions/_shared/filing-links";
import { RELATIVE, couldBePerson, withoutRelatives } from "../../supabase/functions/_shared/filing-privacy";
import type { RelatedPartyDeal } from "../../supabase/functions/_shared/filing-related-parties";

/** Relationship wordings and names below are as filed for the half year to September 2026, except people's names. */
const deal = (party: string, relationship: string | null, amount = 100, over: Partial<RelatedPartyDeal> = {}): RelatedPartyDeal =>
  ({ party, relationship, type: "Sale of goods or services", amount, balance: null, entity: null, ...over });

describe("groupRole", () => {
  it.each([
    ["HOLDING COMPANY", "parent"], ["Ultimate Holding Company", "parent"], ["Parent", "parent"],
    ["Wholly owned Subsidiary", "subsidiary"], ["STEP DOWN SUBSIDIARY", "subsidiary"], ["Subsidary", "subsidiary"], ["Subsidairies", "subsidiary"],
    ["subsidiary of the company", "subsidiary"],
    ["Associate", "associate"], ["Associate Company", "associate"],
    ["Joint Venture", "joint_venture"], ["Associate/Joint Venture", "joint_venture"], ["Jointly controlled entity", "joint_venture"],
  ])("reads %s as the company's own %s", (text, role) => expect(groupRole(text)).toBe(role));

  it.each([
    "Fellow Subsidiary", "Subsidiary of holding company", "Subsidiary of Joint Venture", "Associate of ultimate parent", "Promoter Group",
    "Key management personnel of entity or parent", "Director of Subsidiary", "Joint Managing Director", "Joint venture partner",
    "Former fellow subsidiary", "Entities with joint control or significant influence over entity", "", null,
  ])("leaves out %s", (text) => expect(groupRole(text)).toBeNull());
});

describe("groupMembers", () => {
  it("lists each company once, whatever its spelling, with subsidiaries that filed their own deals", () => {
    const members = groupMembers([
      deal("Acme Steel Limited", "Subsidiary"), deal("ACME STEEL LTD.", "Wholly owned subsidiary"), deal("Holdco Ltd", "Holding Company"),
      deal("Somebody Ltd", "Vendor", 5, { entity: "Acme Tubes Private Limited" }), deal("Fund", "Trust", 5, { entity: "Acme Employees Gratuity Trust" }),
    ]);
    expect(members).toEqual([
      { name: "Acme Steel Limited", role: "subsidiary" }, { name: "Holdco Ltd", role: "parent" }, { name: "Acme Tubes Private Limited", role: "subsidiary" },
    ]);
  });

  it("does not believe four holding companies: the filer wrote its own role in the column", () => {
    const members = groupMembers(["A Ltd", "B Ltd", "C Ltd", "D Ltd"].map((n) => deal(n, "Holding Company")).concat(deal("E Ltd", "Associate")));
    expect(members).toEqual([{ name: "E Ltd", role: "associate" }]);
  });
});

describe("relatedPartyLinks", () => {
  const stocks = [{ key: "TATASTEEL", name: "Tata Steel Limited" }, { key: "TATAPOWER", name: "Tata Power Company Limited" }, { key: "TRF", name: "TRF Limited" }];
  const unlisted = [{ key: "tata-capital", name: "Tata Capital Limited Unlisted Shares" }];
  const filing = (transactions: RelatedPartyDeal[]) => [{ symbol: "TATAPOWER", period_end: "2026-09-30", source_url: "https://nsearchives.nseindia.in/x.xml", transactions }];

  it("finds listed and unlisted companies among the parties and adds up each kind of deal", () => {
    const links = relatedPartyLinks(filing([
      deal("TATA STEEL LTD.", "Promoter Group", 500), deal("M/s Tata Steel Limited", "Promoter Group", 100),
      deal("Tata Steel Limited", "Promoter Group", 700, { type: "Dividend received" }), deal("Tata Capital Ltd", "Promoter Group", 50), deal("Nobody Known Ltd", "Vendor", 9),
    ]), stocks, unlisted);
    expect(links).toHaveLength(2);
    expect(links[0]).toMatchObject({
      filer: "TATAPOWER", filer_name: "Tata Power Company Limited", target_kind: "stock", target: "TATASTEEL", relationship: "Promoter Group", by_subsidiary: false,
      deals: [{ type: "Dividend received", amount: 700 }, { type: "Sale of goods or services", amount: 600 }],
    });
    expect(links[1]).toMatchObject({ target_kind: "unlisted", target: "tata-capital" });
  });

  it("prefers the filer's own deals and says when only a subsidiary dealt", () => {
    const own = relatedPartyLinks(filing([deal("Tata Steel Limited", null, 5), deal("Tata Steel Limited", null, 900, { entity: "Tata Power Solar" })]), stocks, unlisted);
    expect(own[0]).toMatchObject({ by_subsidiary: false, deals: [{ amount: 5 }] });
    const sub = relatedPartyLinks(filing([deal("Tata Steel Limited", null, 900, { entity: "Tata Power Solar" })]), stocks, unlisted);
    expect(sub[0]).toMatchObject({ by_subsidiary: true, deals: [{ amount: 900 }] });
  });

  it("leaves out the filer itself and a name two companies share", () => {
    expect(relatedPartyLinks(filing([deal("Tata Power Company Ltd", null)]), stocks, unlisted)).toEqual([]);
    expect(companyIndex([{ key: "SKFINDIA", name: "SKF India Limited" }, { key: "SKFINDUS", name: "SKF India Ltd" }]).size).toBe(0);
  });
});

describe("withoutRelatives", () => {
  it.each([
    "Relative of Director of Holding Company", "Daughter of the Managing Director of the Company", "Son of Mr. A B, Chairman & Managing Director of the Company",
    "Directors/Key Managerial Personnel of subsidiaries and their relatives", "Relative of KMP of Promoter Company", "WTD and Mother of X Sugar Mills Ltd",
  ])("hides a person filed as %s", (relationship) => expect(withoutRelatives("Jane Roe", relationship)).toEqual({ party: RELATIVE, relationship: null }));

  it.each([
    ["Jane Roe", "Key management personnel of entity or parent"], ["Jane Roe", "Executive Chairman"],
    ["Roe Exports", "Firm in which Director's Relative is Partner"], ["Roe Traders", "A firm, in which a director, manager or his relative is a partner"],
    ["Acme Romania S.r.l.", "Sister Concern of Holding Company"], ["Acme Industries Limited", "Entities controlled by KMP or their relatives"],
  ])("keeps %s, filed as %s", (party, relationship) => expect(withoutRelatives(party, relationship)).toEqual({ party, relationship }));

  it.each(["Mrs. Jane Roe wife of Mr. John Roe", "Mr. Jack Roe, Father of Mr. John Roe", "Mr. Jack Roe (Relative of (Non Executive Director))", RELATIVE])(
    "hides %s whatever the relationship column says", (party) => expect(withoutRelatives(party, "Other Related Party")).toEqual({ party: RELATIVE, relationship: null }));

  it("keeps a firm whose name mentions a relative", () => {
    expect(withoutRelatives("Roe Traders (firm of brother of director)", "Other related party").party).toBe("Roe Traders (firm of brother of director)");
  });

  it("keeps the company but not a sentence that names a relative", () => {
    const filed = withoutRelatives("Roe Limited", "Mrs. Jane Roe, wife of Mr. John Roe, is the director & shareholder");
    expect(filed.party).toBe("Roe Limited");
    expect(filed.relationship).not.toMatch(/Jane|John/);
  });
});

describe("family members who are not called a relative", () => {
  const hidden = { party: "A relative of a director or executive", relationship: null };
  it("hides grandchildren, uncles and close family members", () => {
    expect(withoutRelatives("Asha Example", "Granddaughter of Chairman & Managing Director")).toEqual(hidden);
    expect(withoutRelatives("Ravi Example", "Grandson of A. Example")).toEqual(hidden);
    expect(withoutRelatives("Mr. R Example", "UNCLE OF MANAGING DIRECTOR")).toEqual(hidden);
    expect(withoutRelatives("Mrs. S Example", "Close Members of the family of KMP")).toEqual(hidden);
    for (const filed of ["Close Member of KMP", "Close members of Key Managerial Personnel", "Reletive of KMP", "Relativeof KMP", "Spouce of Director", "Daugther of Mr. A Example"]) {
      expect(withoutRelatives("Asha Example", filed)).toEqual(hidden);
    }
    expect(withoutRelatives("Divya Example", "Company Secretary of Subsidiary, and relative of KMP of Listed Entity")).toEqual(hidden);
    expect(withoutRelatives("Mr. N Example (as family trustee of Example Trust)", "Relatives of Key Management personnel")).toEqual(hidden);
  });
  it("still names companies, trusts and firms", () => {
    const kept = (party: string, relationship: string) => expect(withoutRelatives(party, relationship).party).toBe(party);
    kept("Example Realtors Pvt. Ltd", "Entities controlled by KMP and their close family members");
    kept("Example Family Trust", "Promoter Group");
    kept("Asha Example", "Member of Promoter Group");
    kept("Example Italia S.R.L.", "KMP, Close member of KMP and Enterprises over which KMP have significant influence");
    kept("Example Employees Group Gratuity Scheme", "KMP, Close member of KMP and Enterprises over which KMP/ their close member having significant influence");
    kept("Rainbow Children's Foundation", "Enterprises where key managerial personnel along with their relatives exercise significant influence");
    kept("Laxmi Stone", "Enterprises over which KMP and/or Relatives of KMP are able to exercise significant Influence");
  });
});

describe("couldBePerson", () => {
  it.each(["Mr. A Example", "Shri. Example Kumar", "Mrs.Jane Roe", "Lt. Gen. John Example Roe", "B C Roe", "JANE K ROE", "Others", "0"])("takes %s out of a group list", (name) => expect(couldBePerson(name)).toBe(true));
  it.each([
    "Acme Limited", "ACME PRIVATE LIMTIED", "Siemens AG", "AB SKF", "Pininfarina S.p.A.", "Fluido Slovakia s.r.o", "GuideVision Polska SP. Z O.O.", "Sharda De Mexico S. De RL DE CV", "Anupam Japan GK",
    "Berger Paints Bahrain W.L.L.", "Jio Estonia OÜ", "NBCC R.K. Milen (AOP)", "Dr. Reddy's And Nestle Health Science", "Indian Railways", "M/s Gravita Infotech", "Alcad", "KPI Green Energy", "Endoks Enerji Anonim Sirketi", "Shree Shantinagar Venture",
  ])("keeps %s", (name) => expect(couldBePerson(name)).toBe(false));
});
