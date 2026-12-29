import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ChangesTable from "@/components/large-holders/ChangesTable";
import { filedDate, holderLabel, largest, searchTerm, stakeBefore, type Change } from "@/lib/large-holders";

const change = (over: Partial<Change> = {}): Change => ({
  application_no: "1", symbol: "SMARTLINK", company: "Smartlink Holdings Limited", holder: null, holder_kind: "person", promoter: true,
  side: "bought", mode: "Others", shares: 62667, pct: 0.62, shares_after: 997500, pct_after: 10, from_date: "2026-12-10", to_date: "2026-12-10",
  filed_at: "2026-12-28T11:51:00+00:00", regulation: "Reg29(2)", document_url: null, ...over,
});

describe("stake and wording", () => {
  it("works out the stake before from both sides", () => {
    expect(stakeBefore(change())).toBe(9.38);
    expect(stakeBefore(change({ side: "sold", pct: 0.62, pct_after: 2.02 }))).toBe(2.64);
  });
  it("shows no stake before when a part is missing or cannot be", () => {
    expect(stakeBefore(change({ pct: null }))).toBeNull();
    expect(stakeBefore(change({ pct_after: null }))).toBeNull();
    expect(stakeBefore(change({ side: "both" }))).toBeNull();
    expect(stakeBefore(change({ pct: 0 }))).toBeNull();
    expect(stakeBefore(change({ pct: 12, pct_after: 10 }))).toBeNull();
  });
  it("labels unnamed holders", () => {
    expect(holderLabel(change())).toBe("A promoter (person)");
    expect(holderLabel(change({ promoter: false }))).toBe("An investor (person)");
    expect(holderLabel(change({ promoter: false, holder_kind: "family_trust" }))).toBe("An investor (family trust)");
    expect(holderLabel(change({ promoter: null }))).toBe("A holder (person)");
    expect(holderLabel(change({ holder: "Aktiebolaget SKF", holder_kind: "company" }))).toBe("Aktiebolaget SKF");
  });
  it("dates a filing by the day in India", () => expect(filedDate("2026-12-27T19:00:00+00:00")).toBe("2026-12-28"));
  it("keeps filter syntax out of a search", () => expect(searchTerm('a*,b)("c" & d')).toBe("a b c & d"));
  it("ranks by points and drops a named filing sent twice", () => {
    const named = { holder: "ABC Limited", holder_kind: "company" as const, pct: 5 };
    const out = largest([change({ application_no: "a", pct: 1 }), change({ application_no: "b", ...named }), change({ application_no: "c", ...named }), change({ application_no: "d", pct: null })]);
    expect(out.map((c) => c.application_no)).toEqual(["c", "a"]);
  });
});

describe("ChangesTable", () => {
  it("shows the change without naming a person", () => {
    render(<MemoryRouter><ChangesTable rows={[change()]} caption="x" /></MemoryRouter>);
    expect(screen.getByText("9.38% → 10%")).toBeInTheDocument();
    expect(screen.getByText("A promoter (person)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Smartlink Holdings Limited" })).toHaveAttribute("href", "/stock/SMARTLINK");
    expect(screen.getByText("Not linked")).toBeInTheDocument();
  });
});
