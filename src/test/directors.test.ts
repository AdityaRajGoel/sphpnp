import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { committeeName, ownTrades, type OwnTrade } from "@/lib/directors";
import { directorsFrom, renderDirectorPage } from "../../scripts/lib/director-routes.mjs";
import { directorFact, marketEventsFact } from "../../supabase/functions/_shared/assistant-lookup";
import { buildDirectors, directorDescription, directorSlug, directorTitle, isIndexed, type BoardFiling } from "../../supabase/functions/_shared/directors";
import type { Director } from "../../supabase/functions/_shared/filing-governance";

const seat = (din: string | null, name: string, over: Partial<Director> = {}): Director => ({ din, name, category: "Independent", roles: [], appointed: "2020-04-01", reappointed: null, listed_boards: 1, ...over });
const filing = (symbol: string, directors: Director[], over: Partial<BoardFiling> = {}): BoardFiling => ({ symbol, company: `${symbol} Limited`, period_end: "2026-09-30", source_url: `https://x/${symbol}.xml`, directors, committees: [], ...over });

describe("buildDirectors", () => {
  it("gathers one person's seats by director number, whichever way each company writes the name", () => {
    const rows = buildDirectors([
      filing("ADANIENT", [seat("1", "GAUTAM S. ADANI", { category: "Executive", roles: ["Chairperson"] })]), filing("ACC", [seat("1", "Gautambhai Shantilal Adani")]), filing("ATGL", [seat("1", "Gautam S. Adani")]),
    ], new Map());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ din: "1", slug: "gautam-s-adani", name: "Gautam S. Adani", boards: 3 });
    expect(rows[0].seats.map((s) => s.symbol)).toEqual(["ACC", "ADANIENT", "ATGL"]);
    expect(rows[0].seats[1]).toMatchObject({ company: "ADANIENT Limited", category: "Executive", roles: ["Chairperson"], since: "2020-04-01" });
  });
  it("keeps people who share a name apart, and gives the plain address to the one on more boards", () => {
    const rows = buildDirectors([filing("AAA", [seat("1", "Sanjay Gupta")]), filing("BBB", [seat("2", "SANJAY GUPTA")]), filing("CCC", [seat("2", "Sanjay Gupta")])], new Map());
    expect(rows.map((r) => [r.din, r.slug])).toEqual([["2", "sanjay-gupta"], ["1", "sanjay-gupta-aaa"]]);
  });
  it("keeps the address a person already has", () => {
    const rows = buildDirectors([filing("AAA", [seat("1", "Sanjay Gupta")]), filing("BBB", [seat("2", "Sanjay Gupta")])], new Map([["1", "sanjay-gupta"]]));
    expect(new Map(rows.map((r) => [r.din, r.slug]))).toEqual(new Map([["1", "sanjay-gupta"], ["2", "sanjay-gupta-bbb"]]));
  });
  it("adds the committees the person sits on in each company", () => {
    const committees = [{ name: "Audit Committee", members: [{ name: "MR. ASHA RAO", chair: true }, { name: "B Sen", chair: false }] }, { name: "Risk Management Committee", members: [{ name: "Asha  Rao", chair: false }] }];
    const [asha] = buildDirectors([filing("AAA", [seat("1", "Asha Rao"), seat("2", "B Sen")], { committees })], new Map());
    expect(asha.seats[0].committees).toEqual([{ name: "Audit Committee", chair: true }, { name: "Risk Management Committee", chair: false }]);
  });
  it("lists who shares two or more boards with them", () => {
    const rows = buildDirectors([filing("AAA", [seat("1", "Asha Rao"), seat("2", "B Sen"), seat("3", "C Das")]), filing("BBB", [seat("1", "Asha Rao"), seat("2", "B Sen")])], new Map());
    expect(rows.find((r) => r.din === "1")!.colleagues).toEqual([{ slug: "b-sen", name: "B Sen", shared: 2 }]);
  });
  it("leaves out a seat without a director number: nothing says whose it is", () => {
    expect(buildDirectors([filing("AAA", [seat(null, "Someone")])], new Map())).toEqual([]);
  });
  it("carries nothing private", () => {
    const [row] = buildDirectors([filing("AAA", [{ ...seat("1", "Asha Rao"), pan: "ABCDE1234F", born: "1970-01-01" } as Director])], new Map());
    expect(JSON.stringify(row)).not.toMatch(/ABCDE1234F|1970/);
  });
});

describe("the page's own words", () => {
  const seats = [{ symbol: "AAA", company: "Aaa Industries Limited" }, { symbol: "BBB", company: "BBB BANK LIMITED" }];
  it("fits titles and descriptions to a search result", () => {
    expect(directorTitle("Kumar Mangalam Birla")).toBe("Kumar Mangalam Birla: Directorships and Boards");
    expect(directorTitle("A Very Long Name That Goes On And On Until It Does Not Fit").length).toBeLessThanOrEqual(60);
    expect(directorDescription({ name: "Asha Rao", boards: 2, seats })).toBe("Asha Rao sits on the boards of 2 companies listed on NSE: Aaa Industries and BBB Bank. Role, start date and committees in each.");
    const many = Array.from({ length: 9 }, (_, i) => ({ symbol: `S${i}`, company: `Company Number ${i} Industries Limited` }));
    expect(directorDescription({ name: "Asha Rao", boards: 9, seats: many }).length).toBeLessThanOrEqual(160);
  });
  it("asks search engines to list only people on two or more boards", () => {
    expect(isIndexed({ boards: 1 })).toBe(false);
    expect(isIndexed({ boards: 2 })).toBe(true);
  });
  it("makes a plain address", () => {
    expect(directorSlug("N. Chandrasekaran")).toBe("n-chandrasekaran");
    expect(directorSlug("K V KAMATH")).toBe("k-v-kamath");
  });
});

describe("ownTrades", () => {
  const trade = (symbol: string, person: string) => ({ symbol, person, disclosure_id: `${symbol}${person}` }) as OwnTrade;
  it("matches the same name in any order and case, and nothing shorter", () => {
    const trades = [trade("AAA", "BIRLA KUMAR MANGALAM"), trade("AAA", "Mr. Kumar Mangalam Birla"), trade("AAA", "Kumar Birla"), trade("AAA", "Birla Group Holdings Private Limited")];
    expect(ownTrades(trades, "Kumar Mangalam Birla").map((t) => t.person)).toEqual(["BIRLA KUMAR MANGALAM", "Mr. Kumar Mangalam Birla"]);
    expect(ownTrades([trade("AAA", "Kant")], "Kant")).toEqual([]);
  });
});

describe("committeeName", () => {
  it("drops the word committee, writes it in sentence case and says who chairs", () => {
    expect(committeeName({ name: "NOMINATION AND REMUNERATION COMMITTEE", chair: false })).toBe("Nomination and remuneration");
    expect(committeeName({ name: "Audit Committee", chair: true })).toBe("Audit (chair)");
    expect(committeeName({ name: "IPO Committee", chair: false })).toBe("IPO");
    expect(committeeName({ name: "Committee of Directors", chair: false })).toBe("Committee of directors");
  });
});

describe("the static page", () => {
  const shell = "<html><head><title>x</title></head><body><noscript><p>old</p></noscript></body></html>";
  const row = { slug: "asha-rao", name: "Asha Rao", boards: 2, seats: [
    { symbol: "M&M", company: "MAHINDRA & MAHINDRA LIMITED", category: "Independent", roles: ["Chairperson"] }, { symbol: "BBB", company: "Bbb Limited", category: null, roles: [] }] };
  it("carries the title, the address and a link to each company", () => {
    const html = renderDirectorPage(shell, row);
    expect(html).toContain("<title>Asha Rao: Directorships and Boards</title>");
    expect(html).toContain('<link rel="canonical" href="https://www.sphpnp.com/directors/asha-rao" />');
    expect(html).toContain('<a href="/stock/M%26M">Mahindra &amp; Mahindra</a>: Chairperson, Independent');
    expect(html).not.toContain("old");
  });
  it("is written only for people on two or more boards, with an address that is safe as a file name", () => {
    expect(directorsFrom([row, { ...row, boards: 1 }, { ...row, slug: "../x" }, { ...row, slug: null }])).toEqual([row]);
  });
});

describe("what Ask AI is told", () => {
  it("lists the boards with role and start", () => {
    const seats = [{ symbol: "AAA", company: "Aaa Limited", category: "Independent", roles: ["Chairperson"], since: "2020-04-01" }, { symbol: "BBB", company: "BBB Bank Limited", category: null, roles: [], since: null }];
    expect(directorFact({ name: "Asha Rao", seats })).toBe("Asha Rao, director of 2 NSE-listed companies by their latest governance reports: Aaa (Chairperson, Independent, since 2020-04); BBB Bank (director)");
  });
  it("lists the largest announcements with who, what, how much and when", () => {
    const e = { symbol: "AAA", company: "Aaa Limited", kind: "order", event_date: "2026-12-20", party: "National Highways Authority of India", amount: 6.84e9, title: "Four-lane road" };
    expect(marketEventsFact([e])).toContain("Aaa: order: National Highways Authority of India, Four-lane road, ₹684 Cr (2026-12-20)");
    expect(marketEventsFact([])).toBe("");
  });
});
