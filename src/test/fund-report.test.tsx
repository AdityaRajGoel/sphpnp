import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { FundReportView } from "@/components/world/FundReport";
import type { FundFiling } from "@/lib/market-reports";

const filing: FundFiling = {
  accession: "0000000001-26-000001", url: "https://www.sec.gov/Archives/edgar/data/1/a/primary_doc.xml", date: "2026-08-31", assets: 31.2e9, count: 1160, topTen: 37.29,
  countries: [{ key: "TW", pct: 26.96 }, { key: "IN", pct: 11.28 }, { key: "HK", pct: 2.2 }], currencies: [{ key: "TWD", pct: 27.33 }, { key: "INR", pct: 11.28 }],
  bonds: null, months: [{ month: "2026-07-01", in: 623e6, out: 0 }, { month: "2026-08-01", in: 802e6, out: 1_002e6 }],
};
const show = (over: Partial<FundFiling> = {}) => render(<MemoryRouter><FundReportView name="Sample ETF" filing={{ ...filing, ...over }} /></MemoryRouter>);
const names = (table: RegExp) => within(screen.getByRole("table", { name: table })).getAllByRole("rowheader").map((r) => r.textContent);

describe("what a US-listed fund reports to its regulator", () => {
  it("gives the number of holdings, the ten largest and the money added", () => {
    show();
    const figures = screen.getByLabelText("What Sample ETF reports");
    expect(figures).toHaveTextContent("Number of holdings1,160");
    expect(figures).toHaveTextContent("Ten largest together37.3%");
    expect(figures).toHaveTextContent("Money added, less taken out+423 million US dollarsJul 2026 to Aug 2026");
    expect(figures).not.toHaveTextContent("Interest");
  });
  it("splits the fund by country and currency, with the months of money in and out", () => {
    show();
    expect(names(/By country/)).toEqual(["Taiwan", "India", "Hong Kong"]);
    expect(names(/By currency/)).toEqual(["New Taiwan Dollar", "Indian Rupee"]);
    expect(within(screen.getByRole("table", { name: /Money in and out/ })).getByRole("row", { name: /Aug 2026/ })).toHaveTextContent("8021,002−200");
    expect(screen.queryByRole("table", { name: /bonds are repaid/ })).toBeNull();
    expect(screen.queryByText(/Cayman/)).toBeNull();
    expect(screen.getByRole("link", { name: "Read the original filing" })).toHaveAttribute("href", filing.url);
  });
  it("explains the Cayman Islands where they matter, and gives no sign to nothing", () => {
    show({ countries: [{ key: "CN", pct: 9.4 }, { key: "KY", pct: 10 }], months: [{ month: "2026-06-01", in: 0, out: 0 }, { month: "2026-07-01", in: 110e6, out: 0 }] });
    expect(screen.getByText(/count as the Cayman Islands/)).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: /Money in and out/ })).getByRole("row", { name: /Jun 2026/ })).toHaveTextContent(/2026000$/);
  });
  it("leaves out a split into one country or one currency", () => {
    show({ countries: [{ key: "IN", pct: 99.1 }], currencies: [{ key: "INR", pct: 99.1 }, { key: "USD", pct: 0.4 }] });
    expect(screen.queryByRole("table", { name: /By c/ })).toBeNull();
    expect(screen.queryByText(/Cayman/)).toBeNull();
  });
  it("keeps the ten largest countries and adds up the others", () => {
    show({ countries: ["US", "JP", "GB", "TW", "CA", "FR", "DE", "CH", "AU", "KR", "IN", "SE"].map((key, i) => ({ key, pct: 12 - i })) });
    expect(names(/By country/)).toHaveLength(11);
    expect(within(screen.getByRole("table", { name: /By country/ })).getByRole("row", { name: /Other countries/ })).toHaveTextContent("3.0%");
  });
  it("says who a bond fund lends to and when it is repaid", () => {
    show({ bonds: { kinds: [{ key: "treasury", pct: 48.4 }, { key: "mortgage", pct: 20.5 }], due: [{ key: "under-1", pct: 1.4 }, { key: "over-20", pct: 27 }], coupon: 3.87 } });
    expect(names(/Who it lends to/)).toEqual(["US government", "Home loans, bundled"]);
    expect(names(/bonds are repaid/)).toEqual(["Within a year", "After 20 years"]);
    expect(screen.getByLabelText("What Sample ETF reports")).toHaveTextContent("Interest its bonds pay3.87%");
  });
});
