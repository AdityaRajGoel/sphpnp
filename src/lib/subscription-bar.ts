/** Times subscribed at which the bar is full. Heavily bid SME issues pass 300x; they just fill it. */
export const SUBSCRIPTION_BAR_MAX = 200;

/**
 * Bar length (0-100) for an IPO's overall subscription, on a log scale: issues run from
 * under 1x to several hundred, and a straight scale would show everything below 20x as empty.
 */
export function subscriptionBarPct(times: number | null | undefined): number {
  if (times === null || times === undefined || !Number.isFinite(times) || times <= 0) return 0;
  const pct = (Math.log10(1 + times) / Math.log10(1 + SUBSCRIPTION_BAR_MAX)) * 100;
  return Math.min(100, Math.round(pct * 10) / 10);
}
