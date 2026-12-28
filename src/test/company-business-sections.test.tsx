import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import BoardGovernance from "@/components/stock/BoardGovernance";
import MainBusinesses from "@/components/stock/MainBusinesses";
import OrdersAndDeals from "@/components/stock/OrdersAndDeals";
import TradingPartners from "@/components/stock/TradingPartners";
import WhereItWorks from "@/components/stock/WhereItWorks";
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
    show(<OrdersAndDeals events={events} findPage={none} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show all 9" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });
  it("narrows to one kind, and says which is chosen", () => {
    show(<OrdersAndDeals events={events} findPage={none} />);
    fireEvent.click(screen.getByRole("button", { name: /^Deals/ }));
    expect(screen.getByRole("button", { name: /^Deals/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Widgets")).toBeInTheDocument();
  });
  it("shows nothing for a company with no announcements", () => {
    const { container } = show(<OrdersAndDeals events={[]} findPage={none} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("TradingPartners", () => {
  it("names customers from its orders and the listed companies it ordered from, with links", () => {
    const own = [event({ party: "Oil India Limited", party_symbol: "OIL", amount: 5e9 })];
    const naming = [event({ symbol: "KEC", company: "KEC International Limited", party: "NBCC", party_symbol: "NBCC", amount: 2e9 })];
    show(<TradingPartners filing={null} events={{ own, naming }} findPage={none} />);
    expect(within(screen.getByRole("group", { name: "Customers" })).getByRole("link", { name: "Oil India" })).toHaveAttribute("href", "/stock/OIL");
    expect(within(screen.getByRole("group", { name: "Suppliers" })).getByRole("link", { name: "KEC International" })).toHaveAttribute("href", "/stock/KEC");
  });
  it("stays away when the filings say nothing", () => {
    const { container } = show(<TradingPartners filing={null} events={{ own: [], naming: [] }} findPage={none} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("WhereItWorks and MainBusinesses", () => {
  it("counts orders by country, India left out", () => {
    show(<WhereItWorks filing={null} events={[event({ country: "Nepal", abroad: true }), event({ country: "Nepal", abroad: true }), event({ country: "India", abroad: false })]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Nepal 2");
  });
  it("puts the largest line of business first", () => {
    show(<MainBusinesses filing={filed<Sustainability>({ products: [{ name: "Pumps", pct: 20 }, { name: "Motors", pct: 80 }] as Sustainability["products"] })} />);
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Motors80% of turnover", "Pumps20% of turnover"]);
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
