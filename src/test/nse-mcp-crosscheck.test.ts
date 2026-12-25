import { describe, expect, it } from "vitest";
import { compareQuotes, coverageProblem, parseMcpResponse } from "../../scripts/lib/nse-mcp-crosscheck.mjs";

const q = (symbol: string, close: number, date = "2026-12-18") => ({ symbol, close, open: close, high: close, low: close, prev_close: close, volume: 100, date });
const row = (symbol: string, close: number) => ({ symbol, close, open: close, high: close, low: close, prev_close: close, ttl_trd_qty: 100 });

describe("parseMcpResponse", () => {
  const rpc = { jsonrpc: "2.0", id: 2, result: { content: [{ type: "text", text: JSON.stringify({ quotes: [q("TCS", 2540)] }) }] } };
  it("reads a plain JSON body and an SSE body", () => {
    expect(parseMcpResponse(JSON.stringify(rpc)).quotes[0].symbol).toBe("TCS");
    expect(parseMcpResponse(`event: message\ndata: ${JSON.stringify(rpc)}\n\n`).quotes[0].close).toBe(2540);
  });
  it("throws on an MCP error", () => {
    expect(() => parseMcpResponse(JSON.stringify({ jsonrpc: "2.0", id: 2, error: { message: "bad" } }))).toThrow("MCP error: bad");
  });
});

describe("compareQuotes", () => {
  const ours = Array.from({ length: 40 }, (_, i) => row(`S${i}`, 100));
  const expected = new Set([...ours.map((r) => r.symbol), "GONE"]);

  it("corrects a wrong price and fills a stock we had yesterday but not today", () => {
    const theirs = [...ours.map((r) => q(r.symbol, 100)), q("S1", 101.5), q("GONE", 50), q("NEWCO", 10)].filter((x, i) => !(x.symbol === "S1" && i === 1));
    const r = compareQuotes({ tradeDate: "2026-12-18", ours, expected, theirs });
    expect(r.fixes.map((f: { symbol: string }) => f.symbol)).toEqual(["S1"]);
    expect(r.fixes[0].wrong).toContain("close 100->101.5");
    expect(r.fills.map((f: { symbol: string }) => f.symbol)).toEqual(["GONE"]);
    expect(r.apply).toBe(true);
  });

  it("ignores rounding below a paisa and quotes for another day", () => {
    const r = compareQuotes({ tradeDate: "2026-12-18", ours, expected, theirs: [q("S0", 100.004), q("S2", 90, "2026-12-17")] });
    expect(r.fixes).toEqual([]);
    expect(r.otherDate).toBe(1);
  });

  it("never writes a quote with a missing, zero or impossible price", () => {
    const bad = [{ ...q("S0", 120), close: null }, { ...q("S1", 120), open: 0 }, { ...q("S2", 120), high: 50 }, { ...q("GONE", 50), low: "x" }];
    const r = compareQuotes({ tradeDate: "2026-12-18", ours, expected, theirs: bad });
    expect(r.rejected).toBe(4);
    expect(r.fixes).toEqual([]);
    expect(r.fills).toEqual([]);
  });

  it("keeps our volume when the MCP's is not a count", () => {
    const r = compareQuotes({ tradeDate: "2026-12-18", ours, expected, theirs: [{ ...q("S3", 101), volume: undefined }] });
    expect(r.fixes[0].ttl_trd_qty).toBe(100);
  });

  it("leaves our row alone when the MCP has only a block deal, as with Divi's on 24 Dec 2026", () => {
    const divis = { symbol: "DIVISLAB", open: 12870, high: 12987, low: 12787, close: 12929, prev_close: 12887, ttl_trd_qty: 388944 };
    const block = { symbol: "DIVISLAB", open: 12888, high: 12888, low: 12888, close: 12888, prev_close: 6120.5, volume: 68025, date: "2026-12-24" };
    const r = compareQuotes({ tradeDate: "2026-12-24", ours: [divis], expected: new Set(["DIVISLAB"]), theirs: [block] });
    expect(r.fixes).toEqual([]);
    expect(r.partial).toEqual(["DIVISLAB"]);
  });

  it("does not undo a previous close adjusted for a bonus", () => {
    const sbcl = { symbol: "SBCL", open: 388.6, high: 404.5, low: 381.4, close: 385.4, prev_close: 388.47, ttl_trd_qty: 493262 };
    const theirs = { ...sbcl, prev_close: 1165.4, volume: 493262, date: "2026-12-24" };
    const check = (quote: object) => compareQuotes({ tradeDate: "2026-12-24", ours: [sbcl], expected: new Set(["SBCL"]), theirs: [quote] });
    expect(check(theirs).fixes).toEqual([]);
    expect(check({ ...theirs, close: 386 }).fixes[0]).toMatchObject({ close: 386, prev_close: 388.47 });
  });

  it("refuses to write when more than 5% disagree", () => {
    const r = compareQuotes({ tradeDate: "2026-12-18", ours, expected, theirs: ours.map((x) => q(x.symbol, 120)) });
    expect(r.fixes).toHaveLength(40);
    expect(r.apply).toBe(false);
  });
});

describe("coverageProblem", () => {
  it("flags an outage or a lagging MCP, and passes a full check", () => {
    expect(coverageProblem({ ours: 2000, compared: 0, failedCalls: 40 })).toMatch(/compared 0 of 2000/);
    expect(coverageProblem({ ours: 2000, compared: 1500, failedCalls: 8 })).toMatch(/8 failed calls/);
    expect(coverageProblem({ ours: 2000, compared: 1990, failedCalls: 0 })).toBeNull();
  });
});
