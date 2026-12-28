/** How REITs and InvITs are named and described: the page, the static file, the search and Ask AI share it. Pure: no I/O. */
import type { TrustKind } from "./nse-trusts.ts";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
export const KIND_NAME: Record<TrustKind, string> = { reit: "REIT", invit: "InvIT" };
export const KIND_LONG: Record<TrustKind, string> = { reit: "real estate investment trust", invit: "infrastructure investment trust" };

export type TrustText = { symbol: string; kind: TrustKind; name: string; price: number; paid_1y: number; payouts_1y: number };

export const trustPath = (symbol: string): string => `/reits/${symbol}`;

/** The year's payouts as a share of today's price. Arithmetic on what was paid, not what will be. */
export const paidShare = (t: Pick<TrustText, "price" | "paid_1y">): number | null => (t.price > 0 && t.paid_1y > 0 ? (t.paid_1y / t.price) * 100 : null);

const rupees = (v: number): string => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const times = (n: number): string => `${n} payout${n === 1 ? "" : "s"}`;

export function trustTitle(t: Pick<TrustText, "name" | "symbol">): string {
  const full = `${t.name} (${t.symbol})`;
  return [`${full}: Price and Payouts`, `${t.name}: Price and Payouts`, full, t.name].find((x) => x.length <= TITLE_MAX) ?? t.name.slice(0, TITLE_MAX + 1).replace(/\s+\S*$/, "");
}

export function trustDescription(t: TrustText): string {
  const share = paidShare(t);
  const lead = `${t.name} on NSE: price ${rupees(t.price)}${share === null ? "" : `, ${rupees(t.paid_1y)} a unit paid in the past year in ${times(t.payouts_1y)}`}.`;
  return [`${lead} Payouts split into interest, dividend and capital.`, lead].find((d) => d.length <= DESCRIPTION_MAX) ?? lead.slice(0, DESCRIPTION_MAX);
}
