/**
 * An unlisted share's price, the same everywhere it shows (card, price panel, chart, figures):
 * whole rupees as they are (₹900), paise always to two places (₹50.40, never ₹50.4). A loss per
 * share puts the sign before the rupee (-₹46.30, not ₹-46.30).
 */
export function formatSharePrice(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0) return "₹0";
  const abs = Math.abs(r);
  const text = `₹${abs.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(abs) ? 0 : 2, maximumFractionDigits: 2 })}`;
  return r < 0 ? `-${text}` : text;
}

/** Rupees crore from the filed accounts: -₹5,243 cr for a loss, whole crore from ₹100 cr up. */
export function formatCrore(n: number | null): string {
  if (n === null) return "–";
  const abs = Math.abs(n);
  const text = `₹${abs.toLocaleString("en-IN", { maximumFractionDigits: abs >= 100 ? 0 : 2 })} cr`;
  return n < 0 && text !== "₹0 cr" ? `-${text}` : text;
}

/** Earnings per share: always two decimals ("₹3.00"), so a row never mixes "₹3" with "₹3.91". */
export function formatEps(n: number): string {
  const r = Math.round(n * 100) / 100;
  const text = `₹${Math.abs(r).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return r < 0 ? `-${text}` : text;
}
