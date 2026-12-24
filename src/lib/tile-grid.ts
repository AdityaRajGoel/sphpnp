/** The fewest columns worth using when `max` fit: below this, tiles get too wide for one figure. */
const NARROWEST = 0.6;

/**
 * Columns for `count` tiles with room for `max`: one row when they fit, otherwise the count
 * whose last row is full, or as near full as possible. Fixed column counts left half-empty
 * last rows that differed from company to company (Dec 2026).
 */
export function tileColumns(count: number, max: number): number {
  if (count <= max) return Math.max(count, 1);
  const least = Math.max(2, Math.ceil(max * NARROWEST));
  const options = Array.from({ length: Math.max(max - least + 1, 1) }, (_, i) => max - i);
  const lastRow = (columns: number) => (count % columns === 0 ? 1 : (count % columns) / columns);
  return options.reduce((best, c) => {
    const alone = count % c === 1;
    const bestAlone = count % best === 1;
    if (alone !== bestAlone) return alone ? best : c;
    return lastRow(c) > lastRow(best) ? c : best;
  });
}
