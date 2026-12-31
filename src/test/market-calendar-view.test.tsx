import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DaySection from "@/components/calendar/DaySection";
import WeekAhead from "@/components/calendar/WeekAhead";
import type { Entry } from "@/lib/market-calendar";

const entry = (i: number, over: Partial<Entry> = {}): Entry => ({ id: `e${i}`, date: "2027-01-22", kind: "results", name: `Company ${i}`, text: "Financial Results", href: `/stock/C${i}`, symbol: `C${i}`, rank: 100 - i, estimated: false, ...over });
const calendar = vi.hoisted(() => ({ value: { today: "2027-01-22", entries: [] as unknown[], loading: false, calendar: { isError: false } } }));
vi.mock("@/components/calendar/useMarketCalendar", () => ({ useMarketCalendar: () => calendar.value }));

describe("DaySection", () => {
  it("shows the first eight of a group, then all of them", () => {
    render(<MemoryRouter><DaySection date="2027-01-23" today={false} entries={Array.from({ length: 10 }, (_, i) => entry(i))} /></MemoryRouter>);
    expect(screen.queryByText("Company 9")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all 10" }));
    expect(screen.getByRole("link", { name: "Company 9" }).getAttribute("href")).toBe("/stock/C9");
    expect(screen.getByText("Market closed")).toBeTruthy();
  });
  it("marks an expected date and leaves a company without a page unlinked", () => {
    render(<MemoryRouter><DaySection date="2027-01-22" today entries={[entry(1, { estimated: true, href: null })]} /></MemoryRouter>);
    expect(screen.getByText("Expected date, it can change")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("WeekAhead", () => {
  it("shows five trading days with counts and the three largest names", () => {
    calendar.value.entries = [1, 2, 3, 4].map((i) => entry(i));
    render(<MemoryRouter><WeekAhead /></MemoryRouter>);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(5);
    expect(screen.getByText("4 company results")).toBeTruthy();
    expect(screen.queryByText("Company 4")).toBeNull();
    expect(screen.getAllByText("Nothing dated yet")).toHaveLength(4);
  });
});
