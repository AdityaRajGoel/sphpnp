/** Beyond this the year's equity was close to nothing, and the percentage says so and no more: Dish TV read -2,291%. */
const MOST_ROE_PCT = 200;
/** A year that ended longer ago than this is not "the latest": some companies stopped filing in 2018. */
const OLDEST_DAYS = 730;
const DAY_MS = 86_400_000;

export const meaningfulRoe = (roe: number | null | undefined): number | null =>
  roe === null || roe === undefined || Math.abs(roe) > MOST_ROE_PCT ? null : roe;

/** The newest year of a return-on-equity history that is recent and meaningful enough to head a page. */
export function headlineRoe<T extends { period_end: string; roe: number }>(history: readonly T[] | null | undefined, nowMs = Date.now()): T | null {
  const last = history?.at(-1);
  if (!last || meaningfulRoe(last.roe) === null) return null;
  return nowMs - Date.parse(last.period_end) > OLDEST_DAYS * DAY_MS ? null : last;
}
