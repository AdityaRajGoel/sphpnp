import { describe, expect, it } from "vitest";
import { parseMarketActivity } from "../../supabase/functions/_shared/market-files";
import { activityYears, againstAverage, tradeSize, type ActivityDay, type ActivityMonth } from "@/lib/market-activity";

const FILE = `,31-Dec-2026
The Nifty witnessed an intraday movement of about 264.8 points.The closing index was 0.92 % up as compared to the previous closing index.

, Traded Value (Rs. In Crores), 91302.84
, Traded Quantity (in Lakhs), 51873.25
, Number of Trades, 33972033
, Total Market Capitalisation (Rs. Crores), 50135794.63

,INDEX,PREVIOUS CLOSE,OPEN,HIGH,LOW,CLOSE,GAIN/LOSS
,Nifty 50,     25078.65,     25113.45,     25309.90,     25045.10,     25309.90,231.25
`;
const month = (m: string, sessions: number, daily: number, cap: number): ActivityMonth => ({ month: `${m}-01`, sessions, value_cr: sessions * daily, trades: sessions * 1000, last_date: `${m}-28`, market_cap_cr: cap });
const day = (value_cr: number): ActivityDay => ({ trade_date: "2026-12-31", value_cr, trades: null, market_cap_cr: null });

describe("NSE's market activity file", () => {
  it("reads the four totals above the index table", () => {
    expect(parseMarketActivity(FILE)).toEqual({ trade_date: "2026-12-31", value_cr: 91302.84, quantity_lakh: 51873.25, trades: 33972033, market_cap_cr: 50135794.63 });
  });
  it("gives nothing when the traded value is missing, rather than a zero", () => {
    expect(parseMarketActivity(FILE.replace(/, Traded Value.*\n/, ""))).toBeNull();
    expect(parseMarketActivity("<html>error</html>")).toBeNull();
  });
});

describe("activity by year", () => {
  it("averages over sessions, not over months", () => {
    const [newest, oldest] = activityYears([month("2025-01", 20, 100, 1), month("2026-01", 10, 100, 2), month("2026-02", 30, 200, 3)]);
    expect(newest).toMatchObject({ year: 2026, sessions: 40, daily_cr: 175, daily_trades: 1000, market_cap_cr: 3, change: 75 });
    expect(oldest).toMatchObject({ year: 2025, daily_cr: 100, change: null });
  });
  it("gives no change across a missing year", () => {
    expect(activityYears([month("2023-01", 20, 100, 1), month("2026-01", 20, 200, 2)])[0].change).toBeNull();
  });
  it("leaves a year that has only begun without a change", () => {
    expect(activityYears([month("2026-12", 20, 100, 1), month("2027-01", 1, 50, 1)])[0]).toMatchObject({ year: 2027, daily_cr: 50, change: null });
  });
  it("sets the newest session beside the twenty before it", () => {
    expect(againstAverage([day(150), ...Array.from({ length: 20 }, () => day(100))])).toBeCloseTo(50);
    expect(againstAverage([day(150), day(100)])).toBeNull();
  });
  it("works out the average trade in rupees", () => {
    expect(tradeSize(91302.84, 33972033)).toBeCloseTo(26876, 0);
    expect(tradeSize(100, null)).toBeNull();
  });
});
