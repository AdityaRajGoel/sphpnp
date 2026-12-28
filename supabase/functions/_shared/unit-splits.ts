/**
 * Unit splits in a fund's price or NAV record. Fund houses split units (usually ten or a hundred
 * to one) so that a unit costs less; the published record keeps the old figures, so an ETF that
 * split looks as if it had lost nine tenths of its value. Pure: no I/O.
 */
const RATIOS = [5, 10, 20, 50, 100, 1000];
/** How far the day's own move may take the ratio from the round number. */
const DAY_MOVE = 1.25;

/**
 * How many new units one old unit became between two neighbouring days: 10 for a ten-to-one split,
 * 0.01 when a hundred were put together, 1 for an ordinary day. Two to one is left out on purpose,
 * since a debt fund can lose half its value in a day.
 */
export function splitBetween(older: number, newer: number): number {
  if (!(older > 0) || !(newer > 0)) return 1;
  const near = (ratio: number, f: number) => ratio / f <= DAY_MOVE && f / ratio <= DAY_MOVE;
  const down = RATIOS.find((f) => near(older / newer, f));
  if (down) return down;
  const up = RATIOS.find((f) => near(newer / older, f));
  return up ? 1 / up : 1;
}

/** The record, oldest first, with every earlier figure put in today's units. */
export function unsplit<T>(points: readonly T[], read: (point: T) => number, write: (point: T, value: number) => T): T[] {
  let factor = 1;
  const newestFirst = [...points].reverse().map((point, i, all) => {
    if (i > 0) factor *= splitBetween(read(point), read(all[i - 1]));
    return factor === 1 ? point : write(point, read(point) / factor);
  });
  return newestFirst.reverse();
}
