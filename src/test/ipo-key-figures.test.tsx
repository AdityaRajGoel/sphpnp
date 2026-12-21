import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { IpoIssueFigures, IpoListingFigures } from "@/components/ipo/IpoKeyFigures";
import type { Ipo } from "@/lib/ipo";

const makeIpo = (overrides: Partial<Ipo>): Ipo => ({
  id: "id",
  slug: "acme",
  name: "Acme Industries",
  board: "mainboard",
  type: "Mainboard",
  status: "upcoming",
  price_band_min: 252,
  price_band_max: 265,
  price: "₹252–265",
  lot_size: 56,
  issue_size_crore: 429.07,
  size: "₹429.07 Cr",
  open_date: "2026-12-26",
  close_date: "2026-12-30",
  date: "26 Dec 2026 – 30 Dec 2026",
  allotment_date: null,
  listing_date: "2027-01-04",
  registrar: null,
  rhp_url: null,
  drhp_url: null,
  subscription_qib: null,
  subscription_nii: null,
  subscription_retail: null,
  listing_price: null,
  listing_gain_pct: null,
  source: "chittorgarh",
  source_url: null,
  data_as_of: "2026-12-20T00:00:00Z",
  gmp: 7,
  est_listing_price: null,
  gmp_history: [],
  field_sources: null,
  detail_url: null, min_investment: 14840, min_investment_lots: 1, min_investment_shares: 56,
  min_investment_category: "Retail", face_value: null, issue_type: null, sale_type: null, listing_exchanges: null,
  fresh_issue_crore: null, ofs_crore: null, refund_date: null, credit_date: null, lead_managers: null,
  promoter_holding_pre: null, promoter_holding_post: null, details: null, details_source: null, details_fetched_at: null,
  subscription_total: null, subscription_employee: null, subscription_categories: null, subscription_as_of: null,
  documents: null, news: null, news_fetched_at: null,
  ...overrides,
});

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
const cards = (name: string) => Array.from(screen.getByRole("region", { name }).children) as HTMLElement[];

describe("IpoIssueFigures", () => {
  it("shows the five headline figures of an upcoming issue", () => {
    wrap(<IpoIssueFigures ipo={makeIpo({})} />);
    const text = cards("Key figures").map((c) => c.textContent);
    expect(text).toHaveLength(5);
    expect(text[0]).toContain("Minimum investment (Retail)");
    expect(text[0]).toContain("1 lot · 56 shares at the upper price band");
    expect(text[1]).toContain("₹252–265");
    expect(text[2]).toContain("₹429.07 Cr");
    expect(text[3]).toContain("Latest GMP");
    expect(text[3]).toContain("+2.6% of the ₹265 upper band");
    expect(text[4]).toContain("₹272");
  });

  it("explains the price band as the IPO band", () => {
    wrap(<IpoIssueFigures ipo={makeIpo({})} />);
    const band = within(cards("Key figures")[1]).getByRole("button", { name: "Price band" });
    const note = document.getElementById(band.getAttribute("aria-describedby")!);
    expect(note?.textContent?.toLowerCase()).toContain("ipo");
  });

  it("says a listed issue's grey market was not recorded rather than not yet quoted", () => {
    wrap(<IpoIssueFigures ipo={makeIpo({ status: "listed", gmp: null })} />);
    const gmp = cards("Key figures")[3].textContent;
    expect(gmp).toMatch(/^Last GMP/);
    expect(gmp).toContain("before listing");
    expect(gmp).toContain("Not recorded");
  });

  it("puts every card on the shared three-row grid, so a row's cards share one height", () => {
    wrap(<IpoIssueFigures ipo={makeIpo({})} />);
    for (const card of cards("Key figures")) {
      expect(card.className).toContain("row-span-3");
      expect(card.className).toContain("grid-rows-subgrid");
    }
  });
});

describe("IpoListingFigures", () => {
  it("renders nothing before the issue lists", () => {
    const { container } = wrap(<IpoListingFigures ipo={makeIpo({})} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows how a listed issue opened and has traded", () => {
    wrap(
      <IpoListingFigures
        ipo={makeIpo({
          status: "listed", listing_date: "2026-07-07", listing_exchanges: "NSE, BSE", listing_price: 418,
          listing_gain_pct: 90, listing_day_close: 430.5, listing_day_close_gain_pct: 95.7, nse_symbol: "TEJA",
        })}
      />,
    );
    const text = cards("Listing performance").map((c) => c.textContent);
    expect(text).toHaveLength(5);
    expect(text[0]).toContain("Listed on");
    expect(text[0]).toContain("NSE, BSE");
    expect(text[1]).toContain("₹418.00");
    expect(text[2]).toContain("+90.0%");
    expect(text[3]).toContain("₹430.50");
    for (const card of cards("Listing performance")) expect(card.className).toContain("grid-rows-subgrid");
  });
});
