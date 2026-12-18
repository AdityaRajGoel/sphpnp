/**
 * Display guards for NSE's ETF board. The feed reports 0 for a return it does not
 * have, and a stale or missing indicative NAV makes the premium meaningless.
 */
/** A fund that lost more than this in a year is a bad data point, not a return (even a 3x inverse fund). */
const IMPOSSIBLE_1Y_LOSS = -90;
/** A premium or discount this wide on an Indian ETF is almost always a stale NAV, not a real gap. */
const MAX_BELIEVABLE_PREMIUM = 25;

/** One-year return, or null when the feed has no history (an exact 0.00) or the figure is impossible. */
export function usableOneYear(v: number | null): number | null {
  if (v === null || !Number.isFinite(v) || v === 0 || v <= IMPOSSIBLE_1Y_LOSS) return null;
  return v;
}

/** Premium or discount, or null when there is no NAV or the gap is too wide to trust. */
export function usablePremium(premium: number | null, nav: number | null): number | null {
  if (premium === null || nav === null || !Number.isFinite(premium) || !(nav > 0)) return null;
  return Math.abs(premium) > MAX_BELIEVABLE_PREMIUM ? null : premium;
}
