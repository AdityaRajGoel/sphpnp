import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LongRecord, SecFilings } from "@/components/world/SecRecord";
import type { RecordYear, SecFiling } from "@/lib/sec-company";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const B = 1e9;
const year = (end: string, revenue: number | null, net: number, over: Partial<RecordYear> = {}): RecordYear => ({ end, revenue, net, operating_cash: null, research: null, dividends: null, buybacks: null, ...over });
const YEARS = [year("2021-12-31", 100 * B, 10 * B), year("2022-12-31", 110 * B, -2 * B, { dividends: 3 * B }), year("2023-12-31", 121 * B, 12.1 * B, { dividends: 4 * B, buybacks: 6 * B })];
const filing = (form: string, date: string, items: string[] = []): SecFiling => ({ form, date, items, url: `https://www.sec.gov/Archives/edgar/data/1/${date}/a.htm` });

describe("a US company's long record", () => {
  it("lists every year newest first, without columns nobody reported", () => {
    render(<LongRecord name="Acme" years={YEARS} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Year to", "Revenue", "Net profit", "Net profit margin", "Dividends paid", "Shares bought back"]);
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Dec 2023", "Dec 2022", "Dec 2021"]);
    expect(within(within(table).getAllByRole("row")[1]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["121.0", "12.1", "10.0%", "4.0", "6.0"]);
    expect(within(within(table).getAllByRole("row")[2]).getAllByRole("cell")[1]).toHaveTextContent("−2.0");
    expect(screen.getByText(/Amounts in billion US dollars/)).toBeInTheDocument();
  });

  it("puts the change over the whole record in a sentence, and leaves it out without sales at both ends", () => {
    const { unmount } = render(<LongRecord name="Acme" years={YEARS} />);
    expect(screen.getByText(/Revenue went from \$100 billion in the year to Dec 2021 to \$121 billion in the year to Dec 2023, 10\.0% a year/)).toBeInTheDocument();
    unmount();
    render(<LongRecord name="Acme" years={[year("2020-12-31", null, 1 * B), ...YEARS.slice(1)]} />);
    expect(screen.queryByText(/a year\b.*over/)).toBeNull();
  });
});

describe("a US company's filings", () => {
  const FILINGS = [filing("8-K", "2023-11-02", ["2.02"]), ...Array.from({ length: 14 }, (_, i) => filing("8-K", `2023-10-${String(28 - i)}`, ["5.02"])), filing("10-K", "2023-02-01"), filing("10-K", "2022-02-01")];

  it("says what each is about, links the original and lists yearly reports on their own", () => {
    render(<SecFilings name="Acme" filings={FILINGS} />);
    expect(screen.getByRole("link", { name: /^Results announced/ })).toHaveAttribute("href", FILINGS[0].url);
    const yearly = screen.getByRole("list", { name: "Yearly reports of Acme" });
    expect(within(yearly).getAllByRole("link").map((a) => a.textContent)).toEqual(["2023", "2022"]);
  });

  it("shows the newest dozen and no more", () => {
    render(<SecFilings name="Acme" filings={FILINGS} />);
    expect(within(screen.getByRole("list", { name: "Latest filings of Acme" })).getAllByRole("listitem")).toHaveLength(12);
  });
});
