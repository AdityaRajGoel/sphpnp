import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Loaded by glob so the app's type check does not follow it into the Deno-only npm: imports.
const [load] = Object.values(import.meta.glob("../../supabase/functions/sync-sec/listings.ts"));
type Outcome = { written: number; failed: string[]; blocked?: boolean };
type Saved = { key: string; as_of: string; data: { until: string; listings?: { name: string; price: number | null }[]; forms?: { form: string }[] } };
const run = async (): Promise<Outcome> => ((await load()) as { syncListings: (d: never, o: never) => Promise<Outcome> }).syncListings(db, { recordWrite: vi.fn(), recordFailure: vi.fn() } as never);

let stored: Record<string, object> = {};
let saved: Saved[] = [];
let answers: Record<string, string | number> = {};
let asked: string[] = [];
const db = {
  from: () => {
    let key = "";
    const chain: Record<string, unknown> = { select: () => chain, order: () => chain, eq: (_: string, k: string) => { key = k; return chain; }, range: async () => ({ data: stored[key] ? [{ data: stored[key] }] : [], error: null }), upsert: async (rows: Saved[]) => { saved.push(...rows); return { error: null }; } };
    return chain;
  },
} as never;
const report = () => saved.find((r) => r.key === "us-listings")!;
const line = (form: string, name: string, cik: number, day: string) => `${form}       ${name}       ${cik}      ${day}    edgar/data/${cik}/${cik}-1.txt     `;
const folder = (...days: string[]) => JSON.stringify({ directory: { item: days.map((d) => ({ name: `form.${d}.idx` })) } });
const cover = "<TEXT>The initial public offering price is $12.00.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-30T04:00:00Z") });
  vi.stubGlobal("Deno", { env: { get: () => "test" } });
  vi.stubGlobal("setTimeout", (work: () => void) => { queueMicrotask(work); return 0; });
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const key = Object.keys(answers).find((k) => url.endsWith(k)), answer = key ? answers[key] : 404;
    return typeof answer === "number" ? new Response("no", { status: answer }) : new Response(answer);
  });
  stored = { "us-listing-forms": { until: "2026-12-24", forms: [] } }; saved = []; asked = [];
  answers = {
    "QTR4/index.json": folder("20261224", "20261228", "20261229"),
    "form.20261228.idx": line("CERT", "Acme Bio", 7, "20261228"),
    "form.20261229.idx": line("424B4", "Acme Bio", 7, "20261229"),
    "7-1.txt": cover,
  };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("new US listings", () => {
  it("reads the days since the last look and the cover of each new prospectus", async () => {
    expect(await run()).toMatchObject({ written: 1, failed: [], blocked: false });
    expect(report()).toMatchObject({ as_of: "2026-12-29", data: { until: "2026-12-29", listings: [{ name: "Acme Bio", price: 12 }] } });
    expect(asked.some((url) => url.includes("form.20261224"))).toBe(false);
  });
  it("does not read a prospectus it already has, and drops one older than three months", async () => {
    const old = { cik: 1, name: "Old Co", date: "2026-09-01" }, held = { cik: 7, name: "Acme Bio", date: "2026-12-28", price: 12 };
    stored["us-listings"] = { until: "2026-12-24", listings: [held, old] };
    expect(await run()).toMatchObject({ written: 0, failed: [] });
    expect(report().data.listings).toEqual([held]);
    expect(asked.some((url) => url.endsWith("7-1.txt"))).toBe(false);
  });
  it("stops before a day whose list will not open, and tries it again next time", async () => {
    answers["form.20261229.idx"] = 503;
    stored["us-listings"] = { until: "2026-12-24", listings: [{ cik: 2, name: "Held Co", date: "2026-12-01" }] };
    expect(await run()).toMatchObject({ failed: ["the list of 2026-12-29"], blocked: false });
    expect(report().data.until).toBe("2026-12-28");
    expect(saved.find((r) => r.key === "us-listing-forms")!.data.forms).toHaveLength(1);
  });
  it("is blocked when not even the first day opens", async () => {
    answers["form.20261228.idx"] = 503;
    stored["us-listings"] = { until: "2026-12-24", listings: [{ cik: 2, name: "Held Co", date: "2026-12-01" }] };
    expect(await run()).toMatchObject({ blocked: true });
  });
  it("reads the last quarter's days on the first days of a new one, before its folder is made", async () => {
    vi.setSystemTime(new Date("2027-01-01T04:00:00Z"));
    answers["QTR1/index.json"] = 403;
    expect(await run()).toMatchObject({ written: 1, failed: [], blocked: false });
  });
  it("does not take a refusal of every folder for a new quarter", async () => {
    answers["QTR4/index.json"] = 403;
    await expect(run()).rejects.toThrow("403");
  });
  it("names a prospectus that will not open and keeps its forms for another try", async () => {
    answers["7-1.txt"] = 500;
    stored["us-listings"] = { until: "2026-12-24", listings: [{ cik: 2, name: "Held Co", date: "2026-12-01" }] };
    expect(await run()).toMatchObject({ written: 0, failed: ["Acme Bio: HTTP 500"] });
    expect(saved.find((r) => r.key === "us-listing-forms")!.data.forms).toHaveLength(2);
  });
  it("pairs a certificate with a prospectus read on an earlier run", async () => {
    stored["us-listing-forms"] = { until: "2026-12-28", forms: [{ cik: 7, form: "CERT", name: "Acme Bio", day: "2026-12-28", path: "edgar/data/7/7-0.txt" }] };
    expect(await run()).toMatchObject({ written: 1 });
    expect(asked.some((url) => url.includes("form.20261228"))).toBe(false);
  });
  it("lets old forms go, but not those of a prospectus still to be read", async () => {
    const old = (cik: number, form: string) => ({ cik, form, name: `Co ${cik}`, day: "2026-11-02", path: `edgar/data/${cik}/${cik}-1.txt` });
    stored["us-listing-forms"] = { until: "2026-12-24", forms: [old(5, "CERT"), old(6, "CERT"), old(6, "424B4")] };
    expect(await run()).toMatchObject({ written: 1, failed: ["Co 6: HTTP 404"] });
    expect(saved.find((r) => r.key === "us-listing-forms")!.data.forms).toEqual([old(6, "CERT"), old(6, "424B4"), expect.objectContaining({ form: "CERT" }), expect.objectContaining({ form: "424B4" })]);
  });
  it("keeps the first prospectus when a corrected one follows", async () => {
    stored["us-listings"] = { until: "2026-12-24", listings: [{ cik: 7, name: "Acme Bio", date: "2026-12-20", price: 11 }] };
    expect(await run()).toMatchObject({ written: 0 });
    expect(report().data.listings).toHaveLength(1);
  });
  it("reads only the start of a prospectus", async () => {
    answers["7-1.txt"] = cover + "x".repeat(900_000);
    expect(await run()).toMatchObject({ written: 1, failed: [] });
    const { readStart } = (await Object.values(import.meta.glob("../../supabase/functions/sync-sec/reader.ts"))[0]()) as { readStart: (url: string, length?: number) => Promise<string> };
    const pieces = () => new Response(new ReadableStream({ start(c) { for (let i = 0; i < 10; i += 1) c.enqueue(new TextEncoder().encode("x".repeat(2000))); c.close(); } }));
    vi.stubGlobal("fetch", async () => pieces());
    expect([(await readStart("u")).length, (await readStart("u", 7000)).length]).toEqual([4000, 8000]);
  });
  it("saves nothing when three months of forms hold no listing", async () => {
    answers["form.20261229.idx"] = "";
    await expect(run()).rejects.toThrow("no new listing");
    expect(saved).toEqual([]);
  });
});
