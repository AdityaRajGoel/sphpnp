import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { StockForAnalysis } from "@/components/AIAnalysisModal";
import { DAILY_CAP_MESSAGE, dailyCapBody } from "../../supabase/functions/_shared/ai-daily-cap";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) }),
  },
}));

const STOCK: StockForAnalysis = { symbol: "RELIANCE", name: "Reliance Industries Ltd", price: 1000, change_pct: 1.5, market_cap: 1_800_000, sector: "Energy" };

const mountWithFailure = async (error: unknown) => {
  invoke.mockImplementation((fn: string) => {
    if (fn === "fetch-stock-chart") return Promise.resolve({ data: { success: false }, error: null });
    return Promise.resolve({ data: null, error });
  });
  const { AIAnalysisModal } = await import("@/components/AIAnalysisModal");
  render(<AIAnalysisModal isOpen onClose={() => {}} stock={STOCK} />);
};

const http = (status: number, body: unknown) =>
  new FunctionsHttpError(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

beforeEach(() => invoke.mockReset());
afterEach(cleanup);

describe("AI report when the site-wide daily cap is reached", () => {
  it("says the limit resets at midnight IST instead of asking to try again", async () => {
    await mountWithFailure(http(429, dailyCapBody()));
    expect(await screen.findByText(new RegExp(DAILY_CAP_MESSAGE.slice(0, 40)), {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText(/try again in a moment/i)).toBeNull();
  });

  it("keeps the try-again message for the per-visitor limit and other failures", async () => {
    await mountWithFailure(http(429, { success: false, error: "Rate limit exceeded. Please wait a moment and try again." }));
    expect(await screen.findByText(/temporarily unavailable/i, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText(/resets at midnight/i)).toBeNull();
  });
});
