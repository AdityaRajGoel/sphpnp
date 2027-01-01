import { describe, expect, it } from "vitest";
import { currentOnly, renamedSymbols } from "../../supabase/functions/_shared/renamed-stocks";

const profiles = [{ symbol: "ICICILIFE", bse_code: "540133" }, { symbol: "ICICIPRULI", bse_code: "540133" }, { symbol: "TCS", bse_code: "532540" }];

describe("renamed stocks", () => {
  it("leaves the old symbol out, so its BSE code belongs to the new one", async () => {
    const renamed = await renamedSymbols({ rpc: async () => ({ data: { ICICIPRULI: "ICICILIFE" }, error: null }) });
    const current = currentOnly(profiles, renamed);
    expect(new Map(current.map((p) => [p.bse_code, p.symbol])).get("540133")).toBe("ICICILIFE");
    expect(current).toHaveLength(2);
  });
  it("keeps every company when nothing was renamed, and fails aloud when the list cannot be read", async () => {
    expect(currentOnly(profiles, await renamedSymbols({ rpc: async () => ({ data: null, error: null }) }))).toHaveLength(3);
    await expect(renamedSymbols({ rpc: async () => ({ data: null, error: { message: "timeout" } }) })).rejects.toThrow("timeout");
  });
});
