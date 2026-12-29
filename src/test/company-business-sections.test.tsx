import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import BoardGovernance from "@/components/stock/BoardGovernance";
import MainBusinesses from "@/components/stock/MainBusinesses";
import OrdersAndDeals from "@/components/stock/OrdersAndDeals";
import TradingPartners from "@/components/stock/TradingPartners";
import WhereItWorks from "@/components/stock/WhereItWorks";
import type { AnnualFacts } from "@/lib/annual-report";
import type { StoredEvent } from "@/lib/company-events";
import type { Filed } from "@/lib/filing-facts";
import type { Governance } from "../../supabase/functions/_shared/filing-governance";
import type { Sustainability } from "../../supabase/functions/_shared/filing-sustainability";

const none = () => null;
let made = 0;
const event = (over: Partial<StoredEvent>): StoredEvent => ({
  event_key: `e${made++}`, symbol: "NBCC", company: "NBCC (India) Limited", kind: "order", event_date: "2026-12-01", filed_at: "2026-12-01T10:00:00Z",
  party: null, party_symbol: null, country: null, abroad: null, amount: null, pct: null, title: null, detail: null, timeline: null, is_update: false, extra: {}, source_url: "https://nsearchives.nseindia.in/x.xml", ...over,
});
const filed = <T,>(data: Partial<T>): Filed<T> => ({ period_end: "2026-03-31", basis: null, source_url: "https://nsearchives.nseindia.in/b.xml", filed_at: "2026-08-01", data: data as T });
const show = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("OrdersAndDeals", () => {
  const events = [
    ...Array.from({ length: 7 }, (_, i) => event({ party: `Customer ${i} Limited`, amount: 1e9 })), event({ kind: "acquisition", party: "Widgets Private Limited", pct: 51 }), event({ kind: "capacity", party: "Pune plant" }),
  ];
  it("shows the newest six, then all of them", () => {
    show(<OrdersAndDeals events={events} since="2026-12-25" findPage={none} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show all 9" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });
  it("narrows to one kind, and says which is chosen", () => {
    show(<OrdersAndDeals events={events} since="2026-12-25" findPage={none} />);
    fireEvent.click(screen.getByRole("button", { name: /^Deals/ }));
    expect(screen.getByRole("button", { name: /^Deals/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Widgets")).toBeInTheDocument();
  });
  it("says from when it counts while less than a year has been collected", () => {
    const today = new Date().toISOString().slice(0, 10);
    const recent = [event({ event_date: today, amount: 1e9 })];
    const { unmount } = show(<OrdersAndDeals events={recent} since={today} findPage={none} />);
    expect(screen.getByText(/^Orders announced since \d+ \w+ \d{4}$/)).toBeInTheDocument();
    unmount();
    show(<OrdersAndDeals events={recent} since="2020-01-01" findPage={none} />);
    expect(screen.getByText("Orders announced in 12 months")).toBeInTheDocument();
  });
  it("puts an order against the company's yearly sales when they are known", () => {
    const order = [event({ party: "Oil India Limited", amount: 3.5e10 })];
    const { unmount } = show(<OrdersAndDeals events={order} since="2026-12-25" sales={{ symbol: "NBCC", sales: 1e11, year_end: "2026-03-31" }} findPage={none} />);
    expect(screen.getByText("35% of FY26 sales")).toBeInTheDocument();
    unmount();
    show(<OrdersAndDeals events={order} since="2026-12-25" findPage={none} />);
    expect(screen.queryByText(/of FY26 sales/)).not.toBeInTheDocument();
  });
  it("shows nothing for a company with no announcements", () => {
    const { container } = show(<OrdersAndDeals events={[]} since={null} findPage={none} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("TradingPartners", () => {
  it("names customers from its orders and the listed companies it ordered from, with links", () => {
    const own = [event({ party: "Oil India Limited", party_symbol: "OIL", amount: 5e9 })];
    const naming = [event({ symbol: "KEC", company: "KEC International Limited", party: "NBCC", party_symbol: "NBCC", amount: 2e9 })];
    show(<TradingPartners filing={null} annual={null} events={{ own, naming, since: null, sales: undefined }} findPage={none} />);
    expect(within(screen.getByRole("group", { name: "Customers" })).getByRole("link", { name: "Oil India" })).toHaveAttribute("href", "/stock/OIL");
    expect(within(screen.getByRole("group", { name: "Suppliers" })).getByRole("link", { name: "KEC International" })).toHaveAttribute("href", "/stock/KEC");
  });
  it("stays away when the filings say nothing", () => {
    const { container } = show(<TradingPartners filing={null} annual={null} events={{ own: [], naming: [], since: null, sales: undefined }} findPage={none} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("WhereItWorks and MainBusinesses", () => {
  it("counts orders by country, India left out", () => {
    show(<WhereItWorks filing={null} annual={null} events={[event({ country: "Nepal", abroad: true }), event({ country: "Nepal", abroad: true }), event({ country: "India", abroad: false })]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Nepal 2");
  });
  it("puts the largest line of business first", () => {
    show(<MainBusinesses annual={null} filing={filed<Sustainability>({ products: [{ name: "Pumps", pct: 20 }, { name: "Motors", pct: 80 }] as Sustainability["products"] })} />);
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Motors80% of turnover", "Pumps20% of turnover"]);
  });
});

describe("what the annual report adds", () => {
  const CR = 1e7;
  const annual = (over: Partial<AnnualFacts>): AnnualFacts => ({ fiscal_year: 2026, document_url: "https://www.bseindia.com/xml-data/corpfiling/AttachHis/a.pdf", foreign_exchange: null, regions: null, customers: null, research: null, ...over });
  it("shows sales by region, largest first and the rest of the world last, with the report", () => {
    show(<WhereItWorks filing={null} events={[]} annual={annual({ regions: { total: [1000 * CR, 800 * CR], rows: [{ name: "Rest of the World", now: 300 * CR, before: 200 * CR }, { name: "India", now: 200 * CR, before: null }, { name: "Europe", now: 500 * CR, before: 400 * CR }] } })} />);
    const rows = screen.getAllByRole("listitem").map((l) => l.textContent);
    expect(rows).toEqual(["Europe50% ₹500 Cr₹400 Cr the year before", "India20% ₹200 Cr", "Rest of the World30% ₹300 Cr₹200 Cr the year before"]);
    expect(screen.getByRole("link", { name: "FY26 annual report" })).toHaveAttribute("href", expect.stringContaining("bseindia.com"));
  });
  it("opens a long list of countries with eight, then all", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ name: `Country ${i}`, now: (20 - i) * CR, before: null }));
    show(<WhereItWorks filing={null} events={[]} annual={annual({ regions: { total: [174 * CR, null], rows } })} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
  });
  it("shows foreign exchange, and says none rather than zero", () => {
    show(<WhereItWorks filing={null} events={[]} annual={annual({ foreign_exchange: { earned: [0, null], spent: [120 * CR, 90 * CR] } })} />);
    expect(screen.getByText("Earned").nextSibling).toHaveTextContent("None");
    expect(screen.getByText("Spent").nextSibling).toHaveTextContent("₹120 Cr");
  });
  it("says how many customers bring a tenth of sales, in the company's words", () => {
    show(<TradingPartners filing={null} events={null} findPage={none} annual={annual({ customers: { count: 2, said: "Two customers contributed more than 10% of revenue." } })} />);
    expect(screen.getByText("2 customers")).toBeInTheDocument();
    expect(screen.getByText("Two customers contributed more than 10% of revenue.")).toBeInTheDocument();
  });
  it("shows research spending even when nothing else is filed, and nothing for a report without it", () => {
    const { unmount } = show(<MainBusinesses filing={null} annual={annual({ research: [50 * CR, 40 * CR] })} />);
    expect(screen.getByText(/Spent on research and development, FY26/).parentElement).toHaveTextContent("₹50.0 Cr₹40.0 Cr the year before");
    unmount();
    expect(show(<MainBusinesses filing={null} annual={annual({ research: [0, null] })} />).container).toBeEmptyDOMElement();
  });
});

describe("BoardGovernance", () => {
  const director = (din: string, name: string) => ({ din, name, category: "Independent", roles: [], appointed: "2020-04-01", reappointed: null, listed_boards: 1 });
  it("links each director to their page and to their other companies, not to this one", () => {
    const board = filed<Governance>({ directors: [director("1", "Asha Rao"), director("2", "B Sen")] as Governance["directors"], committees: [], board_meetings: [], complaints: null, cyber_incidents: null, penalties: [], acquisitions: [] });
    show(<BoardGovernance filing={board} symbol="NBCC" members={[{ din: "1", slug: "asha-rao", symbols: ["KEC", "NBCC"] }]} />);
    expect(screen.getByRole("link", { name: "Asha Rao" })).toHaveAttribute("href", "/directors/asha-rao");
    expect(screen.getByRole("link", { name: "KEC" })).toHaveAttribute("href", "/stock/KEC");
    expect(screen.queryByRole("link", { name: "NBCC" })).toBeNull();
    expect(screen.queryByRole("link", { name: "B Sen" })).toBeNull();
  });
});
