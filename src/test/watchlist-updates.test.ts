import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}) } }));

import {
  comingUp, eventLines, holderLines, isMissingTable, ratingLines, resultLines, watched, newestFirst, MAX_SYMBOLS,
} from "@/lib/watchlist-updates";

const names = new Map([["TCS", "Tata Consultancy Services"]]);
const event = (over: Record<string, unknown>) => ({
  event_key: "a", symbol: "KEC", company: "KEC", kind: "order", event_date: "2026-12-17", filed_at: "2026-12-18T05:48:11+00:00",
  party: null, party_symbol: null, country: null, abroad: null, amount: 21350000000, pct: null, title: "New orders", detail: null,
  timeline: null, is_update: false, extra: {}, source_url: "https://example.test/x.xml", ...over,
}) as never;

describe("watched", () => {
  it("keeps the first symbols and says how many are left out", () => {
    const list = Array.from({ length: MAX_SYMBOLS + 3 }, (_, i) => ({ symbol: `S${i}`, name: `N${i}` }));
    const got = watched(list);
    expect(got.symbols).toHaveLength(MAX_SYMBOLS);
    expect(got.more).toBe(3);
  });
});

describe("comingUp", () => {
  const calendar = [
    { event_key: "bse|1", symbol: "TCS", company: "TCS Ltd", event_date: "2027-01-12", purpose: "Financial Results", detail: null, source: "bse" },
    { event_key: "nse|1", symbol: "TCS", company: "TCS Limited", event_date: "2027-01-12", purpose: "Financial Results/Dividend", detail: null, source: "nse" },
    { event_key: "nse|2", symbol: "TCS", company: "TCS Limited", event_date: "2027-01-05", purpose: "Other business matters", detail: null, source: "nse" },
  ] as never[];
  const actions = [{ symbol: "IOC", ex_date: "2026-12-30", action_type: "dividend", value: 3, description: "Interim Dividend - Rs 3 Per Share" }];

  it("lists one line a meeting and ex-date, soonest first, with the watched name", () => {
    const got = comingUp(calendar, actions, [], names, "2026-12-30");
    expect(got.map((l) => [l.date, l.symbol, l.text])).toEqual([
      ["2026-12-30", "IOC", "Ex-dividend: ₹3 a share"],
      ["2027-01-12", "TCS", "Board meeting: Financial Results/Dividend"],
    ]);
    expect(got[1].name).toBe("Tata Consultancy Services");
  });

  it("is empty when nothing is dated", () => {
    expect(comingUp([], [], [], names, "2026-12-30")).toEqual([]);
  });
});

describe("eventLines", () => {
  it("says the order, its value and the filing link, dated by the day in India", () => {
    const [line] = eventLines([event({ filed_at: "2026-12-17T20:00:00+00:00" })], names, "2026-11-30");
    expect(line).toMatchObject({ date: "2026-12-18", text: "Order won: ₹2,135 Cr", href: "https://example.test/x.xml" });
    expect(line.more).toBe("New orders");
  });

  it("drops a repeat of an order first told before the window", () => {
    const first = event({ event_key: "1", event_date: "2026-11-01", filed_at: "2026-11-01T05:00:00+00:00", amount: 1234567891 });
    const again = event({ event_key: "2", event_date: "2026-12-10", filed_at: "2026-12-10T05:00:00+00:00", amount: 1234567891 });
    expect(eventLines([again, first], names, "2026-11-30")).toEqual([]);
  });

  it("leaves out plant and product notices", () => {
    expect(eventLines([event({ kind: "launch" })], names, "2026-11-30")).toEqual([]);
  });

  it("shows no amount when none was filed", () => {
    expect(eventLines([event({ amount: null })], names, "2026-11-30")[0].text).toBe("Order won");
  });
});

describe("ratingLines", () => {
  const row = { app_id: "1", isin: "A", symbol: "SBIN", agency: "ICRA Limited", rating: "AAA", outlook: "Stable", action: "reaffirmed", rating_date: "2026-12-24", broadcast_at: "2026-12-28T08:52:19+00:00", xbrl_url: "https://example.test/r.xml" };

  it("folds the instruments of one filing into one line", () => {
    const got = ratingLines([row, { ...row, isin: "B" }], names);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ date: "2026-12-28", text: "Credit rating reaffirmed: AAA, outlook Stable", more: "ICRA Limited, rating dated 24 Dec 2026" });
  });
});

describe("holderLines", () => {
  const change = { application_no: "1", symbol: "KEC", company: "KEC", holder: null, holder_kind: "person", promoter: true, side: "bought", mode: null, shares: 1, pct: 0.5, shares_after: 2, pct_after: 51.2, from_date: null, to_date: null, filed_at: "2026-12-20T10:00:00+00:00", regulation: null, document_url: null };

  it("names no private person", () => {
    const [line] = holderLines([change as never], names);
    expect(line.holder).toEqual({ label: "A promoter (person)", named: false });
    expect(line.text).toBe("Bought 0.5% of the company, holds 51.2% after");
  });

  it("leaves out figures that were not filed", () => {
    expect(holderLines([{ ...change, pct: null, pct_after: null } as never], names)[0].text).toBe("Bought");
  });
});

describe("resultLines and order", () => {
  it("dates results by the day filed and has no link", () => {
    const [line] = resultLines([{ symbol: "TCS", period_end: "2026-09-30", filed_at: "2026-12-01T05:00:00+00:00" }], names);
    expect(line).toMatchObject({ date: "2026-12-01", text: "Results filed for the period ended 30 Sept 2026", href: null });
  });

  it("sorts newest first without changing the input", () => {
    const input = [{ date: "2026-12-01" }, { date: "2026-12-09" }] as never[];
    expect(newestFirst(input).map((l) => l.date)).toEqual(["2026-12-09", "2026-12-01"]);
    expect((input[0] as { date: string }).date).toBe("2026-12-01");
  });
});

describe("isMissingTable", () => {
  it("knows a table the API does not have from another failure", () => {
    expect(isMissingTable(new Error("Could not find the table 'public.large_holder_changes' in the schema cache"))).toBe(true);
    expect(isMissingTable(new Error('relation "large_holder_changes" does not exist'))).toBe(true);
    expect(isMissingTable(new Error("timeout"))).toBe(false);
  });
});
