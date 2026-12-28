import { describe, expect, it } from "vitest";
import { coinsIssued, holderUrls, parseHolders, parseNetwork, plainName, recentQuarters } from "../../supabase/functions/_shared/crypto-reports";

const day = 86_400;
const start = Date.UTC(2026, 0, 1) / 1000;
const answers = {
  height: 981_998,
  hashrate: { currentHashrate: 885.5e18, hashrates: Array.from({ length: 15 }, (_, i) => ({ timestamp: start + i * day, avgHashrate: (900 + i) * 1e18 })) },
  adjustments: [[1797059800, 979776, 134676186573113.9, 0.928232], [1798348127, 981792, 126670117964737.3, 0.940553]],
  pools: { pools: [...Array.from({ length: 11 }, (_, i) => ({ name: `Pool ${i}`, blockCount: 100 - i })), { name: "Tiny", blockCount: 1 }] },
};

describe("the Bitcoin network", () => {
  const net = parseNetwork(answers, new Date("2026-12-28T00:00:00Z"))!;
  it("works out what has been issued and when the reward next halves", () => {
    expect(coinsIssued(209_999)).toBe(10_500_000);
    expect(coinsIssued(420_000 - 1)).toBe(15_750_000);
    expect(net).toMatchObject({ reward: 3.125, issued: 20_131_247, halving: { height: 1_050_000, blocksLeft: 68_002, reward: 1.5625, about: "2028-04" } });
  });
  it("keeps a point a week, ending on the newest day", () => {
    expect(net.hashrate).toEqual([["2026-01-01", 900], ["2026-01-08", 907], ["2026-01-15", 914]]);
    expect(net.now).toBe(886);
  });
  it("lists difficulty changes newest first and folds small pools into one", () => {
    expect(net.adjustments[0]).toEqual({ date: "2026-12-27", height: 981792, change: -5.94 });
    expect(net.pools.rows).toHaveLength(10);
    expect(net.pools.others).toBe(91);
  });
  it("is null when any part is missing", () => expect(parseNetwork({ ...answers, pools: null }, new Date())).toBeNull());
});

describe("who holds coins", () => {
  const fact = (cik: number, entityName: string, val: number) => ({ cik, entityName, val, end: "2026-09-30" });
  const held = parseHolders({
    CryptoAssetFairValue: { data: [fact(1, "STRATEGY INC", 70e9), fact(2, "iShares Bitcoin Trust ETF", 67e9), fact(1783879, "Robinhood Markets, Inc.", 37e9), fact(5, "CLEANSPARK, INC.", 2e5)] },
    CryptoAssetFairValueCurrent: { data: [fact(4, "BIT DIGITAL, INC.", 2e8), fact(5, "CLEANSPARK, INC.", 8e8)] },
    CryptoAssetFairValueNoncurrent: { data: [fact(4, "BIT DIGITAL, INC.", 2e8), fact(5, "CLEANSPARK, INC.", 1e8)] },
    CryptoAssetCost: { data: [fact(1, "STRATEGY INC", 64e9)] },
  }, new Map([[1, "MSTR"]]))!;
  it("counts a holding tagged twice once, and adds one split in two", () => {
    expect(held.companies).toEqual([{ name: "Strategy", symbol: "MSTR", value: 70e9, cost: 64e9 }, { name: "Cleanspark", symbol: null, value: 9e8, cost: null }, { name: "Bit Digital", symbol: null, value: 2e8, cost: null }]);
  });
  it("keeps funds apart and leaves out coins that belong to customers", () => {
    expect(held.funds.map((f) => f.name)).toEqual(["iShares Bitcoin Trust ETF"]);
    expect(JSON.stringify(held)).not.toContain("Robinhood");
    expect(held.quarter).toBe("2026-09-30");
  });
  it("writes a filer's name as a reader would", () => {
    expect(plainName("Space Exploration Technologies Corp")).toBe("Space Exploration Technologies");
    expect(plainName("BIT     DIGITAL, INC.")).toBe("Bit Digital");
    expect(plainName("BERKSHIRE HATHAWAY INC DEL")).toBe("Berkshire Hathaway");
    expect(plainName("BNB STANDARD CORP")).toBe("BNB Standard");
    expect(plainName("COCA-COLA FEMSA SAB DE CV")).toBe("Coca-Cola Femsa");
    expect(plainName("LIVE NATION ENTERTAINMENT IN")).toBe("Live Nation Entertainment");
    expect(plainName("PG&E CORP")).toBe("PG&E");
    expect(plainName("ISHARES TR")).toBe("iShares Trust");
    expect(plainName("Fidelity® Ethereum Fund")).toBe("Fidelity Ethereum Fund");
  });
  it("asks for finished quarters, newest first", () => {
    expect(recentQuarters(new Date("2026-12-28T00:00:00Z"), 2)).toEqual([{ year: 2026, quarter: 3 }, { year: 2026, quarter: 2 }]);
    expect(recentQuarters(new Date("2027-01-02T00:00:00Z"), 1)).toEqual([{ year: 2026, quarter: 4 }]);
    expect(holderUrls(2026, 3).CryptoAssetCost).toMatch(/CryptoAssetCost\/USD\/CY2026Q3I\.json$/);
  });
});
