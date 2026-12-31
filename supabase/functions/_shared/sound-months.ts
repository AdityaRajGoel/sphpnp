/**
 * Where a monthly price history can be trusted from. Yahoo's monthly closes sometimes switch unit for a month
 * (pence and pounds, or before and after a share split) or for years on end: Nomura's TOPIX fund stood at a tenth
 * of itself in March 2026, F&C Investment Trust flips between two levels a hundred times (Dec 2026).
 * Real months can be wild too, so only three shapes count as a fault.
 */
const STEP_UP = 18; // GameStop rose 17 times in January 2021.
const STEP_DOWN = 0.04;
const SPIKE = 3;
const SPIKE_MONTHS = 2;
const FLIP = 1.8;
const FLIPS = 4;
/** How far apart, as a logarithm, the levels on both sides of a spike may be. */
const SAME_LEVEL = 0.45;

/** Whether the level leaves by more than `times` at `i` and is back `length` months later. */
function leavesAndReturns(levels: readonly number[], i: number, length: number, times: number): boolean {
  if (i + length >= levels.length) return false;
  const out = levels[i] / levels[i - 1];
  const back = levels[i + length] / levels[i + length - 1];
  const opposite = (out > times && back < 1 / times) || (out < 1 / times && back > times);
  return opposite && Math.abs(Math.log(levels[i + length] / levels[i - 1])) < SAME_LEVEL;
}

/** The index of the first month after the last fault; 0 when there is none. */
export function soundFrom(levels: readonly number[]): number {
  const steps = levels.map((_, i) => i).slice(1);
  const jumps = steps.filter((i) => levels[i] / levels[i - 1] > STEP_UP || levels[i] / levels[i - 1] < STEP_DOWN);
  const spikes = steps.flatMap((i) => Array.from({ length: SPIKE_MONTHS }, (_, n) => n + 1)
    .filter((n) => leavesAndReturns(levels, i, n, SPIKE)).map((n) => i + n));
  const flips = steps.filter((i) => leavesAndReturns(levels, i, 1, FLIP)).map((i) => i + 1);
  return Math.max(0, ...jumps, ...spikes, ...(flips.length >= FLIPS ? flips : []));
}
