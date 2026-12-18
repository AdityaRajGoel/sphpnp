/**
 * An unlisted share's price, the same everywhere it shows (card, price panel, chart, figures):
 * whole rupees as they are (₹900), paise always to two places (₹50.40, never ₹50.4).
 */
export function formatSharePrice(n: number): string {
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}
