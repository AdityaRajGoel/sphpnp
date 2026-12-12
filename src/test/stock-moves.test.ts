import { describe, expect, it } from "vitest";
import { cleanBars, eventsByMove, eventTime, findMoves, sessionFor, type Bar, type MoveEvent } from "@/lib/stock-moves";

const day = (i: number) => new Date(Date.UTC(2026, 9, 1) + i * 86_400_000).toISOString().slice(0, 10);
const flat = (n: number, vol = 1000): Bar[] => Array.from({ length: n }, (_, i) => ({ date: day(i), close: 100 + (i % 2) * 0.5, volume: vol }));

describe("findMoves", () => {
  it("flags a 6% jump and its volume against the 20-day average", () => {
    const bars = flat(70);
    bars[50] = { date: day(50), close: bars[49].close * 1.06, volume: 3000 };
    bars[51] = { date: day(51), close: bars[50].close, volume: 1000 };
    const m = findMoves(bars).find((x) => x.date === day(50))!;
    expect(m.unusual).toBe(true);
    expect(m.changePct).toBeCloseTo(6, 5);
    expect(m.volumeRatio).toBeCloseTo(3, 1);
  });
  it("lists only the latest session when nothing is unusual", () => {
    const moves = findMoves(flat(70));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ date: day(69), unusual: false });
  });
  it("raises the bar for a stock that moves a lot every day", () => {
    const bars: Bar[] = Array.from({ length: 70 }, (_, i) => ({ date: day(i), close: 100 * (i % 2 ? 1.04 : 1), volume: 1000 }));
    expect(findMoves(bars).every((m) => !m.unusual)).toBe(true);
  });
  it("ignores moves older than 30 sessions and handles short history", () => {
    const bars = flat(70);
    bars[10] = { date: day(10), close: 150, volume: 1000 };
    expect(findMoves(bars).some((m) => m.date === day(10))).toBe(false);
    expect(findMoves(flat(1))).toEqual([]);
  });
});

describe("event matching", () => {
  const sessions = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
  it("reads a filing after the close against the next session", () => {
    expect(sessionFor("2026-12-08T11:00:00+00:00", sessions)).toBe("2026-12-09"); // 16:30 IST
    expect(sessionFor("2026-12-08T08:00:00+00:00", sessions)).toBe("2026-12-08"); // 13:30 IST
  });
  it("moves a weekend date to the next session and plain dates stay on their day", () => {
    expect(sessionFor("2026-12-06", sessions)).toBe("2026-12-07");
    expect(sessionFor("2026-12-09", sessions)).toBe("2026-12-09");
    expect(sessionFor("2026-12-11", sessions)).toBeNull();
  });
  it("groups and de-duplicates events under move days", () => {
    const moves = [{ date: "2026-12-09", close: 1, changePct: 5, volumeRatio: null, unusual: true }];
    const ev: MoveEvent[] = [
      { id: "a", kind: "filing", at: "2026-12-08T11:00:00+00:00", title: "A" },
      { id: "a", kind: "filing", at: "2026-12-08T11:00:00+00:00", title: "A" },
      { id: "b", kind: "deal", at: "2026-12-07", title: "B" },
    ];
    const g = eventsByMove(moves, ev, sessions);
    expect(g.get("2026-12-09")!.map((e) => e.id)).toEqual(["a"]);
  });
  it("formats IST time", () => {
    expect(eventTime("2026-12-08T11:00:00+00:00")).toBe("16:30");
    expect(eventTime("2026-12-08")).toBeNull();
  });
});

describe("cleanBars", () => {
  it("drops null closes and duplicate dates", () => {
    const out = cleanBars([{ date: "b", close: 2, volume: 1 }, { date: "a", close: null, volume: 1 }, { date: "b", close: 3, volume: 1 }]);
    expect(out).toEqual([{ date: "b", close: 3, volume: 1 }]);
  });
});
