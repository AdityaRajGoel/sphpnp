import { afterEach, describe, expect, it, vi } from "vitest";

// Loaded by glob so the app's type check does not follow it into the Deno-only npm: imports.
const [source] = Object.values(import.meta.glob("../../supabase/functions/sync-world/producers.ts"));
type Sources = (db: never, skipped: string[]) => [string, () => Promise<unknown>][];
const db = (held: object[]) => ({ from: () => ({ select: () => ({ eq: () => ({ gte: () => ({ limit: async () => ({ data: held, error: null }) }) }) }) }) }) as never;
const load = async (name: string, held: object[] = [], skipped: string[] = []) => {
  const { producerSources } = (await source()) as { producerSources: Sources };
  return producerSources(db(held), skipped).find(([n]) => n === name)![1]();
};

afterEach(() => vi.unstubAllGlobals());

describe("the producers' loaders", () => {
  it("asks nothing for crops without a key, and says why", async () => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    vi.stubGlobal("Deno", { env: { get: () => undefined } });
    const skipped: string[] = [];
    expect(await load("crops by country", [], skipped)).toBeNull();
    expect(asked).not.toHaveBeenCalled();
    expect(skipped).toEqual(["crops by country: USDA_PSD_API_KEY is not set"]);
  });
  it("asks nothing while the stored report is fresh", async () => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    for (const name of ["oil by country", "US bond auctions"]) expect(await load(name, [{}])).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
  it.each([["no file for the new year", null], ["one country's January", "2027-01"]])("keeps the year before beside each country in January, with %s", async (_, month) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-25T00:00:00Z") });
    const codes = Array.from({ length: 45 }, (_, i) => String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)));
    const file = (at: string, list: string[]) => ["REF_AREA,TIME_PERIOD,ENERGY_PRODUCT,FLOW_BREAKDOWN,UNIT_MEASURE,OBS_VALUE,ASSESSMENT_CODE", ...list.map((c) => `${c},${at},CRUDEOIL,INDPROD,KBD,${at.slice(2, 4)},1`)].join("\n");
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/2025.csv")) return new Response(file("2025-11", codes));
      if (url.endsWith("primaryyear2026.csv")) return new Response(file("2026-11", codes));
      return url.endsWith("primaryyear2027.csv") && month ? new Response(file(month, ["AA"])) : new Response("", { status: 404 });
    });
    const { rows } = (await load("oil by country")) as { rows: { data: { countries: { code: string; now: { produced: number }; yearAgo: { produced: number } }[] } }[] };
    expect(rows[0].data.countries.find((c) => c.code === "AB")).toMatchObject({ now: { produced: 26 }, yearAgo: { produced: 25 } });
    vi.useRealTimers();
  });
  it("makes two requests for auctions and does not retry a refusal", async () => {
    const asked = vi.fn(async () => new Response("no", { status: 503 }));
    vi.stubGlobal("fetch", asked);
    await expect(load("US bond auctions")).rejects.toThrow("HTTP 503");
    expect(asked.mock.calls.length).toBeLessThanOrEqual(2);
  });
  it("sends the key in a header, never in the address", async () => {
    const asked = vi.fn(async () => new Response("no", { status: 429 }));
    vi.stubGlobal("fetch", asked);
    vi.stubGlobal("Deno", { env: { get: () => "secret-key" } });
    await expect(load("crops by country")).rejects.toThrow("HTTP 429");
    const [url, options] = asked.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("secret-key");
    expect(options.headers).toMatchObject({ "X-Api-Key": "secret-key" });
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
