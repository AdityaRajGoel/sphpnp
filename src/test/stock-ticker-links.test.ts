import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { tickerItemHref } from "@/components/StockTicker";

describe("tickerItemHref", () => {
  it("sends each ticker item to its own page, not all to the screener", () => {
    expect(tickerItemHref({ name: "L&T", symbol: "LT", price: "4,108.50", change: "-0.57%", up: false })).toBe("/stock/LT");
    expect(tickerItemHref({ name: "GOLD", unit: "₹/10g", source: "MCX", price: "₹1,27,589.00", change: "+2.42%", up: true })).toBe("/commodities");
    expect(tickerItemHref({ name: "USD/INR", unit: "", price: "92.99", change: "+0.58%", up: true })).toBe("/commodities");
    expect(tickerItemHref({ name: "INDIA VIX", unit: "", price: "16.55", change: "-1.75%", up: false })).toBe("/market-pulse");
  });
});
