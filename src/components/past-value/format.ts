import { CHART } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { monthLabel } from "@/lib/moves-together";
import { inr } from "@/components/calculators/fields";

export const rupees = (n: number) => inr(Math.round(n));
/** A change keeps its sign, with a true minus. */
export const signed = (n: number, text: (abs: number) => string) => `${n < 0 ? "−" : "+"}${text(Math.abs(n))}`;
export const axisRupees = (v: number) => {
  if (v >= 1e7) return `₹${Number((v / 1e7).toFixed(2))}\u00a0cr`;
  return v >= 1e5 ? `₹${Number((v / 1e5).toFixed(2))}\u00a0lakh` : rupees(v);
};
export const LINE_COLORS = [CHART.series[0], CHART.series[1], CHART.series[2]];
/** The dashes tell the lines apart without colour. */
export const LINE_DASHES = [undefined, "7 3", "2 3"];
export { monthLabel, shortDate };
