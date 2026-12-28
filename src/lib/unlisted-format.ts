/**
 * An unlisted share's price, the same everywhere it shows (card, price panel, chart, figures):
 * whole rupees as they are (₹900), paise always to two places (₹50.40, never ₹50.4). A loss per
 * share puts the sign before the rupee (−₹46.30, not ₹-46.30).
 */
export function formatSharePrice(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0) return "₹0";
  const abs = Math.abs(r);
  const text = `₹${abs.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(abs) ? 0 : 2, maximumFractionDigits: 2 })}`;
  return r < 0 ? `−${text}` : text;
}

/** Rupees crore from the filed accounts: −₹5,243 cr for a loss, whole crore from ₹100 cr up. */
export function formatCrore(n: number | null): string {
  if (n === null) return "–";
  const abs = Math.abs(n);
  const text = `₹${abs.toLocaleString("en-IN", { maximumFractionDigits: abs >= 100 ? 0 : 2 })} cr`;
  return n < 0 && text !== "₹0 cr" ? `−${text}` : text;
}

/** Earnings per share: always two decimals ("₹3.00"), so a row never mixes "₹3" with "₹3.91". */
export function formatEps(n: number): string {
  const r = Math.round(n * 100) / 100;
  const text = `₹${Math.abs(r).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return r < 0 ? `−${text}` : text;
}

/**
 * A ₹ crore figure inside a table whose header already says "₹ crore": the bare number, always
 * one decimal, so a column never mixes "697" with "65.02" or repeats "₹ … cr" in every cell.
 */
export function formatTableCrore(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  const text = Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return n < 0 && text !== "0.0" ? `−${text}` : text;
}

/** "FY2026" / "FY 2026" -> "FY26", the form every unlisted table uses; anything else as it is. */
export function shortFinancialYear(label: string): string {
  const m = /^FY\s?20(\d{2})$/i.exec(label.trim());
  return m ? `FY${m[1]}` : label;
}

/** A share or a growth rate, one decimal, with the site's minus sign. */
export function formatPercent(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  const text = `${Math.abs(n).toFixed(1)}%`;
  return n < 0 && text !== "0.0%" ? `−${text}` : text;
}
