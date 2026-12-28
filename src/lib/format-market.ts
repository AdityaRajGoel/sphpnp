const LAKH_CRORE = 100_000;
/** Below this a lakh-crore figure would round to 0.0x, so the table stays in crore. */
const MIN_FOR_LAKH_CRORE = 20_000;

const group = (n: number, digits: number) => n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * Market caps (in crore) for one table in one unit, so a row never reads
 * "₹94,691" beside "₹16.86 L": lakh crore when every row is large, crore otherwise.
 */
export function marketCapFormatter(valuesInCrore: (number | null)[]): (v: number | null) => string {
  const present = valuesInCrore.filter((v): v is number => v !== null && Number.isFinite(v));
  const lakhCrore = present.length > 0 && Math.min(...present.map(Math.abs)) >= MIN_FOR_LAKH_CRORE;
  return (v) => {
    if (v === null || !Number.isFinite(v)) return "—";
    return lakhCrore ? `₹${group(v / LAKH_CRORE, 2)} L Cr` : `₹${group(v, 0)} Cr`;
  };
}

/** The crore() helper in market-data already ends in "Cr" or "L Cr"; the sentence must not add "crore" again. */
export function fpiFlowSentence(netCr: number): string {
  const abs = Math.abs(netCr);
  const amount = abs >= LAKH_CRORE ? `${(abs / LAKH_CRORE).toFixed(2)}L Cr` : `${abs.toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr`;
  return `Over these sessions foreign investors were net ${netCr >= 0 ? "buyers" : "sellers"} of ₹${amount} of equity.`;
}

export type DayChip = { text: string; tone: "up" | "down" | "flat" };

/** One-decimal day change for a heat chip; a move that rounds to zero is "0.0" and neutral, never "-0.0". */
export function dayChip(change: number): DayChip {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return { text: "0.0", tone: "flat" };
  return { text: `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}`, tone: rounded > 0 ? "up" : "down" };
}

/** Indian-grouped number with exactly two decimals, so a column never mixes "31" with "21.74". */
export const fixed2 = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A change as every page writes it: "+1.24", "−0.38 pts" with a real minus sign, and no sign when it rounds to nothing. */
export function signedNumber(v: number | null | undefined, digits = 2, unit = ""): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const rounded = Number(v.toFixed(digits));
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${group(Math.abs(rounded), digits)}${unit}`;
}

/** signedNumber for a percentage: "+1.24%", "−0.38%", "0.00%". */
export const signedPercent = (v: number | null | undefined, digits = 2): string => signedNumber(v, digits, "%");

/** A figure that is signed only when it is below zero: "4.4%", "−4.4%". */
export const plainNumber = (v: number | null | undefined, digits = 1, unit = ""): string => signedNumber(v, digits, unit).replace(/^\+/, "");

/** An axis in thousands: "15K", "−8.5K". */
export const thousandsTick = (v: number): string => `${withMinus((v / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 }))}K`;

/** An axis in per cent: "50%", "−5%". */
export const percentTick = (v: number): string => withMinus(`${v}%`);

/** Text that starts with a hyphen for a minus ("-17.58%", as a source wrote it) with a real minus sign. */
export const withMinus = (text: string): string => text.replace(/^-(?=[₹$]?\d)/, "−");

/** "1 symbol did not answer." / "3 symbols did not answer." */
export const symbolsDidNotAnswer = (n: number): string => `${n} ${n === 1 ? "symbol" : "symbols"} did not answer.`;

/** ₹ crore with two decimals, so "₹0.5 Cr" never sits above "₹0.52 Cr". */
export const crore2 = (v: number | null | undefined): string => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `₹${fixed2(v)} Cr`);
