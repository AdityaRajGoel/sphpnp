import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import IpoPeersCard from "@/components/ipo/IpoPeersCard";
import type { Ipo, IpoCompanyFacts } from "@/lib/ipo";
import { cleanReading, completeness } from "../../supabase/functions/_shared/prospectus";
import { type PeerRow, withSymbols } from "../../supabase/functions/_shared/prospectus-peers";

const peer = (over: Partial<PeerRow>): PeerRow => ({ name: "Sample Cables Limited", own: false, revenue: 11_074_363_000, price: 943, eps: 57.6, pe: 16.38, ronw: 39.4, nav: 146.31, ...over });
const ROWS = [peer({ symbol: "SAMPLE" }), peer({ name: "Model Power Ltd", revenue: null, eps: -3.1, pe: null, ronw: -5.2, nav: 60 }), peer({ name: "Example Wires Limited", own: true, pe: null })];
const FACTS = { document_kind: "rhp", document_url: "https://nsearchives.nseindia.com/corporate/sample.pdf", document_date: "2026-12-18", peers: { rows: ROWS, left: 0 } } as IpoCompanyFacts;
const show = (facts: Partial<IpoCompanyFacts> | null) => render(<MemoryRouter><IpoPeersCard ipo={{ name: "Example Wires", company_facts: facts && { ...FACTS, ...facts } } as Ipo} /></MemoryRouter>);

describe("the listed companies beside an IPO", () => {
  it("come after the company itself, linked to their own pages, with a dash for what is not printed", () => {
    show({});
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual(["Example Wires", "Sample Cables Limited", "Model Power Ltd"]);
    expect(within(rows[1]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["1,107", "57.60", "16.4", "39.4", "146.31"]);
    expect(within(rows[2]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["—", "−3.10", "—", "−5.2", "60.00"]);
    expect(screen.getByRole("link", { name: "Sample Cables Limited" })).toHaveAttribute("href", "/stock/SAMPLE");
    expect(screen.queryByRole("link", { name: "Model Power Ltd" })).toBeNull();
  });
  it("say when one was left out, and where the figures are from", () => {
    show({ peers: { rows: ROWS, left: 1 } });
    expect(screen.getByText(/One more company is left out/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "red herring prospectus" })).toHaveAttribute("href", FACTS.document_url);
  });
  it("leave out a column with no figures, and the whole section without a rival", () => {
    const { unmount } = show({ peers: { rows: ROWS.map((r) => ({ ...r, revenue: null })), left: 0 } });
    expect(screen.queryByRole("columnheader", { name: /Revenue/ })).toBeNull();
    unmount();
    for (const facts of [null, { peers: undefined }, { peers: { rows: [ROWS[2]], left: 0 } }]) {
      const { container, unmount: gone } = show(facts);
      expect(container).toBeEmptyDOMElement();
      gone();
    }
  });
});

describe("storing them", () => {
  const LISTED = [{ symbol: "SAMPLE", name: "Sample Cables Limited" }, { symbol: "TWIN1", name: "Twin Mills Limited" }, { symbol: "TWIN2", name: "Twin Mills Ltd." }];
  it("links a rival by name, broken words included, and never the company itself or a name two share", () => {
    const rows = withSymbols([peer({ name: "Sample Cabl es Ltd" }), peer({ name: "Twin Mills Limited" }), peer({ name: "Sample Cables Limited", own: true }), peer({ name: "Unknown Works Limited" })], LISTED);
    expect(rows.map((r) => [r.name, r.symbol])).toEqual([["Sample Cables Limited", "SAMPLE"], ["Twin Mills Limited", null], ["Sample Cables Limited", null], ["Unknown Works Limited", null]]);
  });
  it("checks every posted field again", () => {
    const posted = (peers: unknown) => cleanReading({ slug: "example-wires", document: { kind: "rhp", url: "https://nsearchives.nseindia.com/corporate/sample.pdf", date: "2026-12-18" }, peers });
    const clean = posted({ rows: [{ ...peer({}), pe: -4, eps: "57", extra: "x" }, { name: "<b>Bad</b>" }], left: 2 });
    expect(clean?.peers).toEqual({ rows: [{ name: "Sample Cables Limited", own: false, revenue: 11_074_363_000, price: 943, eps: null, pe: null, ronw: 39.4, nav: 146.31 }], left: 2 });
    expect(completeness(clean!)).toBe(1);
    expect(posted({ rows: [peer({ own: true })], left: 0 })?.peers).toEqual({ rows: [], left: 0 });
    expect(posted("nonsense")?.peers).toEqual({ rows: [], left: 0 });
  });
});
