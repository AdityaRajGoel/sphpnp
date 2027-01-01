import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCharts, frontContract } from "../../supabase/functions/_shared/yahoo-batch";

const chart = (bars: number) => ({ timestamp: Array.from({ length: bars }, (_, i) => i) });

describe("frontContract", () => {
  it("is the next delivery month after this one", () => {
    expect(frontContract("CC=F", new Date("2027-01-01"))).toBe("CCH27.NYB");
    expect(frontContract("CC=F", new Date("2027-03-02"))).toBe("CCK27.NYB");
    expect(frontContract("CT=F", new Date("2027-08-10"))).toBe("CTZ27.NYB");
    expect(frontContract("CT=F", new Date("2027-12-01"))).toBe("CTH28.NYB");
    expect(frontContract("GC=F")).toBeNull();
  });
});

describe("fetchCharts", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answering = (bars: Record<string, number>) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const symbols = decodeURIComponent(/symbols=([^&]+)/.exec(url)![1]).split(",");
      asked.push(...symbols);
      const result = symbols.flatMap((symbol) => {
        const known = Object.entries(bars).find(([name]) => symbol.startsWith(name));
        return known ? [{ symbol, response: [chart(known[1])] }] : [];
      });
      return new Response(JSON.stringify({ spark: { result } }));
    }));
    return asked;
  };
  it("takes the contract being traded where Yahoo lost the running series", async () => {
    answering({ "CC=F": 1, "KC=F": 250, CC: 240, CT: 230 });
    const charts = await fetchCharts(["CC=F", "CT=F", "KC=F"], "1y");
    expect(charts.get("CC=F")).toEqual({ chart: { result: [chart(240)] } });
    expect(charts.get("CT=F")).toEqual({ chart: { result: [chart(230)] } });
    expect([...charts.keys()].sort()).toEqual(["CC=F", "CT=F", "KC=F"]);
  });
  it("asks for nothing more when the series is whole, or only today was wanted", async () => {
    const asked = answering({ "CC=F": 250 });
    await fetchCharts(["CC=F"], "1y");
    await fetchCharts(["CT=F"], "1d");
    await fetchCharts(["CT=F"], "10y", "1mo");
    expect(asked.filter((s) => s.endsWith(".NYB"))).toEqual([]);
  });
});
