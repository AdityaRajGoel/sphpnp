import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as [string, ...unknown[]][]);
vi.mock("@/integrations/supabase/client", () => {
  const query: object = new Proxy({}, {
    get: (_, name: string) => name === "then"
      ? (done: (v: unknown) => void) => done({ data: [], error: null, count: 0 })
      : (...args: unknown[]) => { calls.push([name, ...args]); return query; },
  });
  return { supabase: { from: () => query } };
});

import { fetchBonds } from "@/lib/bonds";
import { istToday } from "@/lib/market-data";

describe("the bond list", () => {
  beforeEach(() => { calls.length = 0; });

  it("leaves out bonds already repaid, with and without a search", async () => {
    const unpaid = ["or", `matures_on.is.null,matures_on.gte.${istToday()}`];
    await fetchBonds({ kind: "treasury_bill", term: "", tradedOnly: false, sort: "matures", limit: 20 });
    expect(calls.filter(([name]) => name === "or")).toEqual([unpaid]);
    calls.length = 0;
    await fetchBonds({ kind: "company", term: "REC", tradedOnly: false, sort: "matures", limit: 20 });
    expect(calls.filter(([name]) => name === "or")).toEqual([unpaid, ["or", "issuer.ilike.%REC%,symbol.ilike.%REC%"]]);
  });
});
