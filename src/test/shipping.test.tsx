import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseShipping, SHIPPING_ROUTES, shippingUrl } from "../../supabase/functions/_shared/shipping";
import { shippingFacts, type ShipPoint } from "@/lib/shipping";

const day = (date: string | number, portname: string, n_total: number, n_tanker: number) => ({ attributes: { date, portname, n_total, n_tanker } });
/** Monday 14 to Sunday 20 December 2026. */
const week = (portname: string, totals: number[]) => totals.map((n, i) => day(`2026-12-${14 + i}`, portname, n, 1));

describe("the IMF's daily ship counts", () => {
  it("averages a whole week, dated by the Sunday that ends it", () => {
    expect(parseShipping({ features: week("Strait of Hormuz", [3, 4, 2, 3, 5, 3, 2]) })).toEqual([
      { series: "SHIPS:hormuz:all", period: "2026-12-20", value: 3.1 },
      { series: "SHIPS:hormuz:tankers", period: "2026-12-20", value: 1 },
    ]);
  });
  it("leaves out a week with a day missing, and a day counted twice does not fill it", () => {
    const six = week("Suez Canal", [30, 31, 32, 33, 34, 35]);
    expect(parseShipping({ features: [...six, six[0]] })).toEqual([]);
  });
  it("files a row by the route's name, and drops one it does not show", () => {
    expect(parseShipping({ features: week("Dover Strait", [9, 9, 9, 9, 9, 9, 9]) })).toEqual([]);
    expect(parseShipping({ features: week("Bab el-Mandeb Strait", [9, 9, 9, 9, 9, 9, 9]) })[0].series).toBe("SHIPS:bab-el-mandeb:all");
  });
  it("reads a date given in milliseconds", () => {
    const features = Array.from({ length: 7 }, (_, i) => day(Date.UTC(2026, 11, 14 + i), "Panama Canal", 30, 10));
    expect(parseShipping({ features })[0]).toEqual({ series: "SHIPS:panama:all", period: "2026-12-20", value: 30 });
  });
  it("says so when it is refused or the answer is cut short, instead of storing half", () => {
    expect(() => parseShipping({ error: { code: 429, message: "Too many requests." } })).toThrow("PortWatch 429: Too many requests.");
    expect(() => parseShipping({ exceededTransferLimit: true, features: week("Suez Canal", [1, 1, 1, 1, 1, 1, 1]) })).toThrow("cut the answer short");
    expect(parseShipping("<html>")).toEqual([]);
  });
  it("asks for every route it shows in one request", () => {
    const where = new URL(shippingUrl("2024-12-01")).searchParams.get("where")!;
    for (const r of SHIPPING_ROUTES) expect(where).toContain(`'${r.port}'`);
    expect(where).toContain("DATE '2024-12-01'");
  });
});

const points: ShipPoint[] = [
  ["hormuz", "all", "2025-12-21", 50], ["hormuz", "tankers", "2025-12-21", 30], ["hormuz", "all", "2026-12-20", 3], ["hormuz", "tankers", "2026-12-20", 0.9],
  ["suez", "all", "2025-12-21", 40], ["suez", "tankers", "2025-12-21", 0.4], ["suez", "all", "2026-12-20", 44], ["suez", "tankers", "2026-12-20", 12],
  ["panama", "all", "2026-12-13", 30], ["panama", "tankers", "2026-12-13", 9],
].map(([route, kind, period, value]) => ({ series: `SHIPS:${route}:${kind}`, period: String(period), value: Number(value) }));

describe("what the page says about the sea routes", () => {
  it("sets the newest week beside the same week a year before", () => {
    const facts = shippingFacts(points)!;
    expect(facts.week).toBe("2026-12-20");
    expect(facts.routes.map((r) => [r.id, r.all.value, r.all.yearAgo])).toEqual([["hormuz", 3, 50], ["suez", 44, 40]]);
    expect(facts.routes[0].trend).toHaveLength(2);
  });
  it("says nothing without figures", () => expect(shippingFacts([])).toBeNull());
});

const stored = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => {
  const query = { select: () => query, eq: () => query, order: () => query, range: () => Promise.resolve({ data: stored.rows, error: null }) };
  return { supabase: { from: () => query } };
});
import Shipping from "@/components/world/Shipping";

const show = () => render(<QueryClientProvider client={new QueryClient()}><Shipping /></QueryClientProvider>);

describe("the shipping section", () => {
  beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
  beforeEach(() => { stored.rows = []; });
  it("is not on the page until figures are stored", async () => {
    const { container } = show();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe("");
  });
  it("lists each route with its change, credits the source and charts the one chosen", async () => {
    stored.rows = points;
    show();
    const hormuz = (await screen.findByRole("rowheader", { name: /Strait of Hormuz/ })).closest("tr")!;
    expect(within(hormuz).getAllByRole("cell").map((c) => c.textContent)).toEqual(["3.0", "−94.0%", "0.9", "−97.0%"]);
    const suez = screen.getByRole("rowheader", { name: /Suez Canal/ }).closest("tr")!;
    // Under one tanker a day the year before: too few to measure a change from.
    expect(within(suez).getAllByRole("cell")[3].textContent).toBe("—");
    expect(screen.getByRole("link", { name: "IMF PortWatch" })).toHaveAttribute("href", "https://portwatch.imf.org");
    fireEvent.change(screen.getByRole("combobox", { name: "Route" }), { target: { value: "suez" } });
    expect(screen.getByRole("img", { name: /through Suez Canal/ })).toBeInTheDocument();
  });
});
