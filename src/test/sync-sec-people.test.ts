import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Loaded by glob so the app's type check does not follow it into the Deno-only npm: imports.
const [load] = Object.values(import.meta.glob("../../supabase/functions/sync-sec/people.ts"));
type Outcome = { written: number; failed: string[]; wrapped?: boolean; blocked?: boolean };
type Step = "syncInsiders" | "syncStakes" | "syncPay";
const run = async (step: Step): Promise<Outcome> => ((await load()) as Record<Step, (d: never, o: never) => Promise<Outcome>>)[step](db, { recordWrite: vi.fn(), recordFailure: vi.fn() } as never);

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let saved: { table: string; rows: Row[] }[] = [];
let refuse: string | null = null;
const db = {
  from: (table: string) => {
    const chain: Row = {};
    for (const step of ["select", "eq", "neq", "not", "order"]) chain[step] = () => chain;
    return { ...chain, ...Object.assign(chain, { range: async () => ({ data: tables[table] ?? [], error: null }) }), upsert: async (rows: Row[]) => { if (refuse === table) return { error: { message: "refused" } }; saved.push({ table, rows }); return { error: null }; } };
  },
} as never;
const savedMark = () => saved.filter((s) => s.table === "market_reports").at(-1)?.rows[0].data;
const savedTrades = () => saved.filter((s) => s.table === "sec_insider_trades").flatMap((s) => s.rows.map((r) => r.accession));

let answers: Record<string, string | number> = {};
let asked: string[] = [];
const SETS = ["2026q3", "2026q2", "2026q1", "2025q4"];
const page = SETS.map((q) => `<a href="/files/x/${q}_form345.zip">`).join("");
const folder = (...days: string[]) => JSON.stringify({ directory: { item: days.map((d) => ({ name: `form.${d}.idx` })) } });
const list = (...accessions: string[]) => accessions.map((a) => `4                ACME      7      20261001    edgar/data/7/${a}.txt`).join("\n");
const sale = `<ownershipDocument><documentType>4</documentType><issuerCik>7</issuerCik><reportingOwner><rptOwnerName>LEE ANN</rptOwnerName></reportingOwner><nonDerivativeTransaction><transactionDate><value>2026-09-30</value></transactionDate><transactionCode>S</transactionCode><transactionShares><value>5</value></transactionShares><transactionPricePerShare><value>10</value></transactionPricePerShare></nonDerivativeTransaction></ownershipDocument>`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-06T04:00:00Z") });
  vi.stubGlobal("Deno", { env: { get: () => "test" } });
  vi.stubGlobal("setTimeout", (work: () => void) => { queueMicrotask(work); return 0; });
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const key = Object.keys(answers).find((k) => url.endsWith(k)), answer = key ? answers[key] : url.includes("insider-transactions") ? page : /\/\d-\d+\.txt$/.test(url) ? sale : 404;
    return typeof answer === "number" ? new Response("no", { status: answer }) : new Response(answer);
  });
  tables = { sec_companies: [{ symbol: "ACME", cik: 7 }], world_stocks: [{ symbol: "ACME", price: 10 }], market_reports: [{ data: { sets: SETS, day: "2026-09-30" } }] };
  saved = []; asked = []; answers = {}; refuse = null;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("reading insiders' forms day by day", () => {
  it("passes over no quarter between the mark and today", async () => {
    answers = { "2026/QTR3/index.json": folder("20260930"), "2026/QTR4/index.json": folder("20261001", "20261231"), "form.20261001.idx": list("1-1"), "form.20261231.idx": list("1-2") };
    expect(await run("syncInsiders")).toMatchObject({ written: 2, failed: [], wrapped: true, blocked: false });
    expect(savedTrades()).toEqual(["1-1", "1-2"]);
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-12-31" });
  });
  it("does not jump over a finished quarter whose list is missing", async () => {
    answers = { "2026/QTR3/index.json": folder("20260930"), "2027/QTR1/index.json": folder("20270104"), "form.20270104.idx": list("1-1") };
    await expect(run("syncInsiders")).rejects.toThrow("404");
    expect(saved).toEqual([]);
  });
  it("keeps the days read before one whose list fails", async () => {
    answers = { "2026/QTR3/index.json": folder("20260930"), "2026/QTR4/index.json": folder("20261001", "20261002"), "form.20261001.idx": list("1-1"), "form.20261002.idx": 403 };
    expect(await run("syncInsiders")).toMatchObject({ failed: ["the list of 2026-10-02: HTTP 403"], wrapped: false, blocked: false });
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-10-01" });
  });
  it("waits at a form that will not open, but not at one that has been removed", async () => {
    answers = { "2026/QTR3/index.json": folder(), "2026/QTR4/index.json": folder("20261001"), "form.20261001.idx": list("1-1", "1-2"), "1-2.txt": 500 };
    expect(await run("syncInsiders")).toMatchObject({ failed: ["1-2"], blocked: true });
    expect(asked.filter((u) => u.endsWith("1-2.txt"))).toHaveLength(2);
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-09-30" });
    answers["1-2.txt"] = 404;
    expect(await run("syncInsiders")).toMatchObject({ failed: [], blocked: false });
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-10-01" });
  });
  it("stops in the middle of a busy day and goes on after the last form read", async () => {
    const many = Array.from({ length: 501 }, (_, i) => `1-${1000 + i}`);
    answers = { "2026/QTR3/index.json": folder(), "2026/QTR4/index.json": folder("20261001"), "form.20261001.idx": list(...many) };
    expect(await run("syncInsiders")).toMatchObject({ written: 500, wrapped: false });
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-09-30", part: { day: "2026-10-01", after: "1-1499" } });
    tables.market_reports = [{ data: savedMark() }];
    expect(await run("syncInsiders")).toMatchObject({ written: 1, wrapped: true });
    expect(savedMark()).toEqual({ sets: SETS, day: "2026-10-01" });
  });
  it("does not move the mark when the trades were not stored", async () => {
    answers = { "2026/QTR3/index.json": folder(), "2026/QTR4/index.json": folder("20261001"), "form.20261001.idx": list("1-1") };
    refuse = "sec_insider_trades";
    expect(await run("syncInsiders")).toMatchObject({ blocked: true });
    expect(savedMark()).toBeUndefined();
  });
});

describe("reading holders' forms", () => {
  const form = (accession: string) => ({ accession, form: "SCHEDULE 13G", date: "2026-04-29" });
  const paper = "<x><issuerCik>7</issuerCik><coverPageHeaderReportingPersonDetails><reportingPersonName>A Fund</reportingPersonName><classPercent>7</classPercent></coverPageHeaderReportingPersonDetails></x>";
  it("saves in groups, and lets a company's list wait for a form that failed", async () => {
    tables.sec_companies = Array.from({ length: 20 }, (_, i) => ({ symbol: `C${i}`, cik: 7, stake_forms: [form(`2-${i}`)], stakes_read: null }));
    answers = Object.fromEntries(tables.sec_companies.map((_, i) => [`/2${i}/primary_doc.xml`, i === 3 ? 500 : paper]));
    expect(await run("syncStakes")).toMatchObject({ written: 19, failed: ["C3"], blocked: false });
    expect(saved.length).toBeGreaterThan(1);
    const rows = saved.flatMap((s) => s.rows);
    expect(rows.find((r) => r.symbol === "C3")).toMatchObject({ stakes_read: {}, stakes: [] });
    expect(rows.find((r) => r.symbol === "C4")).toMatchObject({ stakes: [{ holder: "A Fund", percent: 7 }] });
  });
});
