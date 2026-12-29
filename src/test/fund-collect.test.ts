import { describe, expect, it } from "vitest";
import { collectFunds, type FundCollection, type FundReader } from "../../supabase/functions/_shared/fund-collect";

const day = (ago: number): string => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);

/** Runs it and remembers what it stored. */
async function run(symbols: string[], reader: FundReader, marks: FundCollection["marks"] = {}) {
  const stored = new Map<string, object>(), state = { marks };
  const outcome = await collectFunds({ symbols, marks, read: reader, save: async (reports, now) => { reports.forEach((r) => stored.set(r.symbol, r.report)); state.marks = now; return []; } });
  return { outcome, stored, marks: state.marks };
}

type Filing = { accession: string; filed: string; date: string; series: string | null; fund?: number };
const xml = ({ series, date }: Filing) => `<x>${series ? `<seriesId>${series}</seriesId>` : ""}<repPdDate>${date}</repPdDate><netAssets>1000</netAssets><invstOrSec><curCd>USD</curCd><pctVal>50</pctVal><assetCat>EC</assetCat><invCountry>US</invCountry></invstOrSec></x>`;
/** The regulator's site with these filings by filer. */
function site(filings: Record<number, Filing[]>, funds: unknown[][] = [], companies: Record<string, number> = {}) {
  const asked: string[] = [];
  const find = (url: string): string => { asked.push(url); const f = Object.values(filings).flat().find((x) => url.includes(x.accession.replace(/-/g, ""))); if (!f) throw new Error("HTTP 404"); return xml(f); };
  const reader: FundReader = {
    json: async (url) => {
      if (url.includes("company_tickers_mf")) return { data: funds };
      if (url.includes("company_tickers")) return { fields: ["cik", "name", "ticker"], data: Object.entries(companies).map(([ticker, cik]) => [cik, ticker, ticker]) };
      const list = filings[Number(/CIK0*(\d+)/.exec(url)?.[1])];
      if (!list) throw new Error("HTTP 500");
      return { filings: { recent: { form: list.map(() => "NPORT-P"), accessionNumber: list.map((f) => f.accession), filingDate: list.map((f) => f.filed), reportDate: list.map((f) => f.date) } } };
    },
    text: async (url) => find(url),
    start: async (url) => find(url),
    paced: async (items, work) => { for (const item of items) await work(item); },
  };
  return { reader, asked };
}
const TRUST: Filing[] = [
  { accession: "0000000010-26-000003", filed: day(5), date: "2026-09-30", series: "S1" },
  { accession: "0000000010-26-000002", filed: day(6), date: "2026-09-30", series: "S2" },
  { accession: "0000000010-26-000001", filed: day(95), date: "2026-06-30", series: "S1" },
];
const FUNDS = [[10, "S1", "C1", "AAA"]];

describe("collecting the funds' own reports", () => {
  it("stores the newest report of a wanted fund and how far the filer was read", async () => {
    const { outcome, stored, marks } = await run(["AAA"], site({ 10: TRUST }, FUNDS).reader);
    expect(outcome).toEqual({ written: 1, failed: [], wrapped: true, blocked: false });
    expect(stored.get("AAA")).toMatchObject({ accession: "0000000010-26-000003", date: "2026-09-30", count: 1 });
    expect(marks).toEqual({ 10: `${day(5)} 0000000010-26-000003` });
  });
  it("opens nothing it has read before", async () => {
    const { reader, asked } = site({ 10: TRUST }, FUNDS);
    const { outcome, stored } = await run(["AAA"], reader, { 10: `${day(5)} 0000000010-26-000003` });
    expect(outcome).toMatchObject({ written: 0, wrapped: true });
    expect([asked, stored.size]).toEqual([[], 0]);
  });
  it("stops at its limit and goes on from there the next time", async () => {
    const many = Array.from({ length: 450 }, (_, i): Filing => ({ accession: `0000000010-26-${String(i).padStart(6, "0")}`, filed: day(9), date: "2026-09-30", series: i === 449 ? "S1" : "S9" }));
    const { reader } = site({ 10: many }, FUNDS), first = await run(["AAA"], reader);
    expect(first.outcome).toMatchObject({ written: 0, wrapped: false });
    expect((await run(["AAA"], reader, first.marks)).outcome).toMatchObject({ written: 1, wrapped: true });
  });
  it("takes a filer that is one fund by its ticker, but not another filer's series for it", async () => {
    const own: Filing[] = [{ accession: "0000000020-26-000001", filed: day(3), date: "2026-09-30", series: null }], other: Filing[] = [{ accession: "0000000030-26-000001", filed: day(3), date: "2026-09-30", series: "S7" }];
    const { stored } = await run(["ONE", "TWO"], site({ 20: own, 30: other }, [], { ONE: 20, TWO: 30 }).reader);
    expect([...stored.keys()]).toEqual(["ONE"]);
  });
  it("goes on with the other filers when one does not answer, and leaves its mark where it was", async () => {
    const { outcome, marks } = await run(["AAA", "BBB"], site({ 10: TRUST }, [...FUNDS, [40, "S5", "C5", "BBB"]]).reader);
    expect(outcome).toMatchObject({ written: 1, failed: ["filer 40"], blocked: false });
    expect(Object.keys(marks)).toEqual(["10"]);
  });
});
