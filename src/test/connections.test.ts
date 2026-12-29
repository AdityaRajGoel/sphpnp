import { describe, expect, it } from "vitest";
import { buildConnections, diagramPicks, isOrganisation, nameIndex, startCompanies, stepPath, trailOf, type ConnectionInput } from "@/lib/connections";
import type { StoredEvent } from "@/lib/company-events";
import type { Deal } from "@/lib/market-data";
import type { RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";

const names = nameIndex([
  { symbol: "TATAPOWER", name: "Tata Power Company Limited" },
  { symbol: "TATASTEEL", name: "Tata Steel Limited" },
  { symbol: "NELCO", name: "Nelco Limited" },
  { symbol: "SJVN", name: "SJVN Limited" },
  { symbol: "E2E", name: "E2E Rail Limited" },
]);

const link = (over: Partial<RelatedPartyLink>): RelatedPartyLink => ({
  filer: "TATAPOWER", filer_name: "Tata Power Company Limited", target_kind: "stock", target: "TATASTEEL", target_name: "Tata Steel Limited",
  relationship: "Promoter Group", deals: [{ type: "Sale of goods or services", amount: 5_861_300_000 }], by_subsidiary: false,
  period_end: "2026-09-30", source_url: "https://x/1", ...over,
});
const event = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: "k", symbol: "TATAPOWER", company: null, kind: "order", event_date: "2026-12-03", filed_at: "2026-12-03T10:00:00Z",
  party: "SJVN Limited", party_symbol: "SJVN", country: null, abroad: null, amount: 3_840_000_000, pct: null, title: null, detail: null,
  timeline: null, is_update: false, extra: {}, source_url: "https://x/e", ...over,
});
const deal = (over: Partial<Deal>): Deal => ({ deal_key: "d", trade_date: "2026-12-24", kind: "block", symbol: "TATAPOWER", company: "Tata Power", client: "ALPHA CAPITAL MASTER FUND", side: "buy", quantity: 337692, price: 1225.2, ...over }) as Deal;

const input = (over: Partial<ConnectionInput> = {}): ConnectionInput => ({
  self: { symbol: "TATAPOWER", name: "Tata Power Company Limited" }, names,
  links: { named: [], namedBy: [] }, group: [], foreignParent: null, events: { own: [], naming: [] }, board: [], deals: [], ...over,
});

describe("buildConnections", () => {
  it("returns nothing when there are no records", () => {
    expect(buildConnections(input())).toEqual([]);
  });

  it("lists a company once with every kind of link, group first", () => {
    const out = buildConnections(input({
      links: { named: [link({})], namedBy: [] },
      group: [{ name: "Tata Steel Ltd.", role: "associate", pct: null, source: { label: "The filing", url: null }, period_end: "2026-09-30" }],
    }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ symbol: "TATASTEEL", section: "group" });
    expect(out[0].facts.map((f) => f.type)).toEqual(["associate", "dealing"]);
    expect(out[0].facts[1].more).toEqual(["Sale of goods or services ₹586 Cr."]);
  });

  it("states a group role once, from the yearly report when it has one", () => {
    const [c] = buildConnections(input({
      links: { named: [link({ relationship: "Subsidiary" })], namedBy: [link({ filer: "TATASTEEL", target: "TATAPOWER", relationship: "Holding Company" })] },
      group: [{ name: "Tata Steel Limited", role: "subsidiary", pct: 66.43, period_end: "2026-03-31", source: { label: "The yearly report", url: null } }],
    }));
    expect(c.facts.filter((f) => f.type === "subsidiary")).toHaveLength(1);
    expect(c.facts[0].text).toContain("66.43% held");
  });

  it("matches a filed name that adds The, and says whose stake a parent's is", () => {
    const [c] = buildConnections(input({
      group: [{ name: "The Tata Steel Limited", role: "parent", pct: 50.04, period_end: "2026-03-31", source: { label: "The yearly report", url: null } }],
    }));
    expect(c.symbol).toBe("TATASTEEL");
    expect(c.facts[0].text).toContain("it holds 50.04% of this company");
  });

  it("never lists the company itself", () => {
    const out = buildConnections(input({
      links: { named: [link({ target: "TATAPOWER" })], namedBy: [link({ filer: "TATAPOWER", target: "TATAPOWER" })] },
      group: [{ name: "Tata Power Company Limited", role: "parent", pct: null, source: { label: "", url: null }, period_end: "2026-09-30" }],
      events: { own: [event({ party_symbol: "TATAPOWER" })], naming: [] },
      board: [{ name: "A Person", slug: "a", symbols: ["TATAPOWER"], source: { label: "", url: null } }],
    }));
    expect(out).toEqual([]);
  });

  it("reads orders from both sides", () => {
    const out = buildConnections(input({ events: { own: [event({})], naming: [event({ symbol: "E2E", company: "E2E Rail Limited", party_symbol: "TATAPOWER", event_key: "2", amount: null })] } }));
    const by = Object.fromEntries(out.map((c) => [c.symbol, c.facts[0].type]));
    expect(by).toEqual({ SJVN: "customer", E2E: "supplier" });
    expect(out.find((c) => c.symbol === "E2E")!.facts[0].more).toEqual([]);
    expect(out.find((c) => c.symbol === "SJVN")!.facts[0].more).toEqual(["₹384 Cr"]);
  });

  it("gives no direction to a notice of an order placed, and leaves out changes and bids", () => {
    const out = buildConnections(input({ events: {
      own: [event({ kind: "order_changed" }), event({ title: "The company has been declared L1 bidder" })],
      naming: [event({ symbol: "E2E", kind: "order_given", party_symbol: "TATAPOWER" })],
    } }));
    expect(out.map((c) => c.facts.map((f) => f.type))).toEqual([["order"]]);
  });

  it("does not name a person who is not a director", () => {
    const out = buildConnections(input({
      events: { own: [event({ party: "Himanshu Baghel", party_symbol: null })], naming: [] },
      deals: [deal({ client: "RAMESH KUMAR" }), deal({ client: "GROVER FAMILY TRUST", deal_key: "2" })],
    }));
    expect(out).toEqual([]);
  });

  it("keeps an unlisted customer without a link", () => {
    const [c] = buildConnections(input({ events: { own: [event({ party: "Bilaspur Division, South East Central Railway", party_symbol: null })], naming: [] } }));
    expect(c).toMatchObject({ symbol: null, href: null, section: "orders" });
  });

  it("joins boards by symbol and names the director", () => {
    const [c] = buildConnections(input({ board: [{ name: "A Person", slug: "a-person", symbols: ["NELCO", "UNKNOWNCO"], source: { label: "The board filing", url: null } }] }));
    expect(c.symbol).toBe("NELCO");
    expect(c.facts[0].person).toEqual({ name: "A Person", href: "/directors/a-person" });
  });

  it("shows one entry for a firm that bought and sold", () => {
    const [c, ...rest] = buildConnections(input({ deals: [deal({}), deal({ deal_key: "2", side: "sell" })] }));
    expect(rest).toEqual([]);
    expect(c.href).toBe("/bulk-block-deals/investor/alpha-capital-master-fund");
    expect(c.facts[0].text).toBe("Bought 3,37,692 shares in a block deal on 24 Dec 2026.");
  });
});

describe("helpers", () => {
  it("tells firms from people", () => {
    expect(isOrganisation("BOFA SECURITIES EUROPE SA")).toBe(true);
    expect(isOrganisation("RAMESH KUMAR")).toBe(false);
    expect(isOrganisation("2015 GROVER FAMILY TRUST")).toBe(false);
  });
  it("keeps a short trail without the company itself", () => {
    expect(trailOf("A,B,C,D,E,F", "C")).toEqual(["B", "D", "E", "F"]);
    expect(trailOf(null, "A")).toEqual([]);
    expect(stepPath("M&M", ["A"])).toBe("/connections?c=M%26M&via=A");
    expect(stepPath("B", [])).toBe("/connections?c=B");
  });
  it("draws at most fourteen, taking each kind in turn", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ key: `${i}`, name: `${i}`, symbol: null, href: null, section: i < 25 ? "group" as const : "boards" as const, facts: [] }));
    const picks = diagramPicks(many);
    expect(picks).toHaveLength(14);
    expect(picks.filter((p) => p.section === "boards")).toHaveLength(5);
  });
  it("counts each linked company once for the start list", () => {
    const rows = [link({}), link({ filer: "TATASTEEL", target: "TATAPOWER" }), link({ target: "NELCO" })];
    expect(startCompanies(rows, 1)).toEqual([{ symbol: "TATAPOWER", links: 2 }]);
  });
  it("shows no two companies that are linked to each other", () => {
    const pair = (filer: string, target: string) => link({ filer, target });
    const rows = [pair("A", "B"), pair("A", "C"), pair("A", "D"), pair("B", "C"), pair("B", "D"), pair("C", "D"), pair("X", "Y")];
    expect(startCompanies(rows, 4).map((c) => c.symbol)).toEqual(["A", "X"]);
  });
});
