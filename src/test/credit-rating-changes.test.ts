import { describe, expect, it, vi } from "vitest";
import { countSecurities, direction, gradeOf, groupLines, linkSymbols, matches, outlookText, windowOf, type RatingRow } from "@/lib/credit-rating-changes";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const row = (over: Partial<RatingRow> = {}): RatingRow => ({
  app_id: "1", isin: "INE084A08169", symbol: "BANKINDIA", company: "Bank Of India", agency: "CRISIL Ratings Limited",
  rating: "AA+", outlook: "Stable", action: "revised", rating_date: "2026-12-18", prev_rating: "AA",
  prev_agency: "CRISIL Ratings Limited", broadcast_at: "2026-12-18T05:00:00+00:00", xbrl_url: null, ...over,
});

describe("gradeOf", () => {
  it("reads agency spellings onto one scale", () => {
    expect(gradeOf("[ICRA]AA+")).toEqual(gradeOf("IND AA+"));
    expect(gradeOf("CARE AA+n(Double A Plus)")).toBeNull();
    expect(gradeOf("CARE AA+ (Double A Plus)")).toEqual(gradeOf("AA+"));
    expect(gradeOf("IND A/Stable")).toEqual(gradeOf("A"));
  });
  it("keeps long term, short term and structured scales apart", () => {
    expect(gradeOf("A1+")?.scale).toBe("short");
    expect(gradeOf("AA+")?.scale).toBe("long");
    expect(gradeOf("IND AA(CE)")?.scale).not.toBe(gradeOf("IND AA")?.scale);
    expect(gradeOf("Crisil PPMLD AA")?.scale).not.toBe("long");
  });
  it("leaves odd rows out", () => {
    for (const r of ["WD", "WITHDRAWN", "AAA/A1+", "IVR BBB+t", "Provisional IND AA(CE)/Stable", "NA", ""]) expect(gradeOf(r)).toBeNull();
  });
});

describe("direction", () => {
  it("compares a revised rating with the one before", () => {
    expect(direction(row())).toBe("raised");
    expect(direction(row({ rating: "A+", prev_rating: "AA" }))).toBe("lowered");
    expect(direction(row({ rating: "A2", prev_rating: "A1+" }))).toBe("lowered");
  });
  it("says nothing across agencies, scales, other actions or equal grades", () => {
    expect(direction(row({ prev_agency: "ICRA Limited" }))).toBeNull();
    expect(direction(row({ prev_agency: null }))).toBeNull();
    expect(direction(row({ rating: "A1+", prev_rating: "AA+" }))).toBeNull();
    expect(direction(row({ action: "reaffirmed" }))).toBeNull();
    expect(direction(row({ prev_rating: "AA+" }))).toBeNull();
    expect(direction(row({ prev_rating: null }))).toBeNull();
  });
});

describe("groupLines", () => {
  it("makes one line per company, agency, date, action and rating, counting each ISIN once", () => {
    const [line, ...rest] = groupLines([row(), row({ isin: "INE084A08170" }), row({ app_id: "2" })]);
    expect(rest).toHaveLength(0);
    expect(line).toMatchObject({ securities: 2, unnumbered: false, move: "raised" });
  });
  it("keeps revisions from different earlier grades apart, newest date first", () => {
    const lines = groupLines([row({ rating_date: "2023-12-13" }), row(), row({ prev_rating: "A" })]);
    expect(lines.map((l) => l.rating_date)).toEqual(["2026-12-18", "2026-12-18", "2023-12-13"]);
  });
  it("takes the filing link of the latest filing and does not change its input", () => {
    const list = [row({ xbrl_url: "old" }), row({ xbrl_url: "new", broadcast_at: "2026-12-19T05:00:00+00:00" })];
    const copy = JSON.stringify(list);
    expect(groupLines(list)[0].xbrl_url).toBe("new");
    expect(JSON.stringify(list)).toBe(copy);
    expect(groupLines([])).toEqual([]);
  });
  it("does not count a placeholder as an ISIN", () => {
    expect(countSecurities(["ISINPROPOSED", "XXX000X00000", "ZZZ000Z00000", "PROPOSEDNCDS"])).toBe(0);
    expect(groupLines([row({ isin: "ISINPROPOSED" })])[0].unnumbered).toBe(true);
  });
});

describe("filters and labels", () => {
  const lines = groupLines([row(), row({ action: "assigned", agency: "ICRA Limited", prev_rating: null })]);
  it("filters by action and agency", () => {
    expect(lines.filter((l) => matches(l, "raised", ""))).toHaveLength(1);
    expect(lines.filter((l) => matches(l, "revised", ""))).toHaveLength(1);
    expect(lines.filter((l) => matches(l, "lowered", ""))).toHaveLength(0);
    expect(lines.filter((l) => matches(l, "all", "ICRA Limited"))).toHaveLength(1);
  });
  it("shows an outlook only when it is one", () => {
    expect(outlookText({ outlook: "Stable" })).toBe("Stable");
    expect(outlookText({ outlook: "A1+" })).toBeNull();
    expect(outlookText({ outlook: "Withdrawn" })).toBeNull();
    expect(outlookText({ outlook: null })).toBeNull();
  });
  it("gives back to back 30 day windows", () => {
    const now = Date.parse("2026-12-30T00:00:00Z");
    expect(windowOf(0, now)).toEqual({ from: "2026-11-30", to: null });
    expect(windowOf(1, now)).toEqual({ from: "2026-10-31", to: "2026-11-30" });
  });
});

describe("linkSymbols", () => {
  const listed = [
    { symbol: "JSFB", name: "Jana Small Finance Bank Limited", isin: "INE953L01027" },
    { symbol: "UNIONBANK", name: "Union Bank of India", isin: "INE692A01016" },
    { symbol: "AAA", name: "Twin One", isin: "INE111A01011" },
    { symbol: "BBB", name: "Twin Two", isin: "INE111A01029" },
  ];
  const link = (over: Partial<RatingRow>) => linkSymbols([row(over)], listed)[0].link;
  it("uses a held symbol, then the ISIN issuer code, then the exact name", () => {
    expect(link({ symbol: "UNIONBANK" })).toBe("UNIONBANK");
    expect(link({ symbol: "NA", isin: "INE953L08311" })).toBe("JSFB");
    expect(link({ symbol: null, isin: "ISINPROPOSED", company: "UNION BANK OF INDIA" })).toBe("UNIONBANK");
  });
  it("does not link when unknown or shared", () => {
    expect(link({ symbol: null, isin: "INE219X07199", company: "IndiGrid Infrastructure Trust" })).toBeNull();
    expect(link({ symbol: null, isin: "INE111A07011", company: "Twin" })).toBeNull();
  });
});
