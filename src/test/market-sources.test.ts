import { afterEach, describe, expect, it, vi } from "vitest";
type Sources = (db: never) => [string, () => Promise<{ rows: object[] } | null>][];

// By a path in a variable: a plain import would pull the function's "npm:" types into the site's type check.
const MARKETS = "../../supabase/functions/sync-world/markets.ts";
const { marketSources } = (await import(/* @vite-ignore */ MARKETS)) as { marketSources: Sources };

type Held = Record<string, object[]>;
const fakeDb = (held: Held) => ({ from: (table: string) => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: held[table] ?? [], error: null }), range: async () => ({ data: held[table] ?? [], error: null }) };
  return q;
} }) as never;
const load = (held: Held, name: string) => marketSources(fakeDb(held)).find(([n]) => n === name)![1]();
const list = [{ fileName: "CFTC_CUMULATIVE_FOREX_2026_12_29.zip", rowCount: 50_000, fullFilePath: "https://x.s3.amazonaws.com/f.zip" }];
const listOnly = () => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(list))));

describe("the loaders", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("leaves a day already read alone", async () => {
    listOnly();
    expect(await load({ market_reports: [{ data: { date: "2026-12-29", spot: null } }] }, "rupee forwards abroad")).toBeNull();
  });
  it("adds the spot rate when it arrives after the file", async () => {
    listOnly();
    const out = await load({ market_reports: [{ data: { date: "2026-12-29", spot: null } }], rbi_reference_rates: [{ rate: 93.5, per_units: 1 }] }, "rupee forwards abroad");
    expect(out?.rows[0]).toMatchObject({ key: "rupee-offshore", as_of: "2026-12-29", data: { spot: { rate: 93.5, date: "2026-12-29" } } });
  });
});
