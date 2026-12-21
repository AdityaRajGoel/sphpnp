import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { IPO_TERM_ALIASES, termIdFor, TERM_ALIASES } from "@/lib/term-aliases";
import { getTerm } from "@/lib/glossary";
import { AutoTerm } from "@/components/ui/term";

describe("termIdFor", () => {
  it("maps the labels pages actually print to glossary entries", () => {
    expect(termIdFor("P/E Ratio")).toBe("pe");
    expect(termIdFor("EPS (TTM)")).toBe("eps");
    expect(termIdFor("Market Cap")).toBe("market-cap");
    expect(termIdFor("Delivery %")).toBe("delivery-pct");
    expect(termIdFor("52W High:")).toBe("week-52");
    expect(termIdFor("Subscribed")).toBe("subscription");
    expect(termIdFor("Open interest")).toBe("oi");
  });

  it("leaves ordinary words alone", () => {
    expect(termIdFor("Price")).toBeUndefined();
    expect(termIdFor("Status")).toBeUndefined();
    expect(termIdFor("Total")).toBeUndefined();
  });

  it("points every alias at a term that exists", () => {
    for (const [alias, id] of Object.entries(TERM_ALIASES)) expect(getTerm(id), alias).toBeTruthy();
    for (const [alias, id] of Object.entries(IPO_TERM_ALIASES)) expect(getTerm(id), `ipo: ${alias}`).toBeTruthy();
  });

  it("reads a label on an IPO page as the IPO term", () => {
    // On a stock page "Price band" is the daily circuit band; on an IPO page it is the bidding range.
    expect(termIdFor("Price band")).toBe("price-band");
    expect(termIdFor("Price band", "ipo")).toBe("ipo-price-band");
    expect(termIdFor("Lot size", "ipo")).toBe("ipo-lot");
    expect(termIdFor("Subscribed", "ipo")).toBe("subscription");
  });

  it("gives the issue price its own entry, not the band's", () => {
    expect(termIdFor("Issue price")).toBe("issue-price");
    expect(getTerm("issue-price")?.term).toBe("Issue price");
  });
});

describe("AutoTerm", () => {
  it("adds the definition to a known label and passes others through", () => {
    render(
      <MemoryRouter>
        <dl>
          <dt><AutoTerm>Lot size</AutoTerm></dt>
          <dt><AutoTerm>Status</AutoTerm></dt>
        </dl>
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /lot size/i })).toBeInTheDocument();
    expect(screen.getByText("Status").tagName).toBe("DT");
  });
});
