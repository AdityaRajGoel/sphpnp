import type { ReactNode } from "react";
import { motion } from "motion/react";
import RangeBar from "@/components/stock/RangeBar";
import type { StockHeader } from "@/hooks/useStockFundamentals";
import { revealItem } from "@/lib/motion";
import { Term } from "@/components/ui/term";

/**
 * The quote figures the screener already syncs, shown on the stock page.
 *
 * These were fetched into the same row the page header reads and simply never
 * rendered — a comment in StockPage.tsx had acknowledged the gap for some time.
 * Nothing new is computed here; this is the existing data reaching the surface
 * it was always meant for.
 *
 * The one rule that matters: a missing figure renders as an em dash, never as a
 * zero. The sync now omits a field it could not read rather than writing 0, so
 * null means "the upstream did not give us this" — and a 0 P/E printed as a
 * number would be a statement about a listed company that nobody actually made.
 */

export const inr = (value: number, digits = 2) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

/** Indian convention: 12,34,567 becomes 12.35 L, 1,23,45,678 becomes 1.23 Cr. */
const compactVolume = (value: number): string => {
  if (value >= 1e7) return `${(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `${(value / 1e5).toFixed(2)} L`;
  return value.toLocaleString("en-IN");
};

const TERMS: Record<string, string> = { "52-week range": "week-52", Volume: "volume", "Prev close": "previous-close", Open: "ohlc" };

const Metric = ({ label, value, className = "" }: { label: string; value: ReactNode | null; className?: string }) => (
  <div className={`min-w-0 ${className}`}>
    <dt className="text-sm font-medium text-muted-foreground">{TERMS[label] ? <Term id={TERMS[label]}>{label}</Term> : label}</dt>
    <dd
      className={`mt-2 text-sm font-semibold tabular-nums ${
        value === null ? "text-muted-foreground" : "text-foreground"
      }`}
    >
      {/* An em dash, not "0" and not an empty cell: the reader can tell the
          difference between a figure we do not have and a figure that is zero. */}
      {value ?? "—"}
    </dd>
  </div>
);

/** Low and high under a wide bar, the price marked on it. */
const range = (low: number | null, high: number | null, price: number | null, label: string): ReactNode | null =>
  low !== null && high !== null ? (
    <span className="block">
      <RangeBar low={low} high={high} value={price} label={label} thick />
      <span className="mt-2 flex justify-between font-mono text-[0.8125rem] tabular-nums">
        <span>{inr(low)}</span>
        <span>{inr(high)}</span>
      </span>
    </span>
  ) : null;

/** Day and 52-week ranges as bars, then volume, open and previous close. P/E and market cap sit beside the price in StockHeader. */
const QuoteMetrics = ({ header }: { header: StockHeader }) => {
  const ranges: { label: string; value: ReactNode | null }[] = [
    { label: "Today's range", value: range(header.day_low, header.day_high, header.price, "Day range") },
    { label: "52-week range", value: range(header.low_52, header.high_52, header.price, "52-week range") },
  ];
  const figures: { label: string; value: ReactNode | null }[] = [
    { label: "Volume", value: header.volume !== null ? compactVolume(header.volume) : null },
    { label: "Open", value: header.open_price !== null ? inr(header.open_price) : null },
    { label: "Prev close", value: header.prev_close !== null ? inr(header.prev_close) : null },
  ];

  // Nothing to show is not the same as a row of dashes: if the sync has given us
  // none of these, the section stays away rather than implying a broken page.
  if ([...ranges, ...figures].every((m) => m.value === null)) return null;

  return (
    <motion.section {...revealItem()} aria-labelledby="quote-h" className="surface h-full rounded-surface border bg-card p-5 sm:p-6">
      <h2 id="quote-h" className="text-h3">Where the price sits</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Each bar runs from the lowest to the highest price in that period. The dark marker is today&apos;s price.</p>
      <dl aria-label="Quote metrics" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 max-sm:[&>:last-child]:col-span-2">
        {ranges.map((m) => <Metric key={m.label} label={m.label} value={m.value} className="col-span-full mb-3" />)}
        {figures.map((m) => (
          <div key={m.label} className="min-w-0 rounded-xl bg-muted/60 px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">{TERMS[m.label] ? <Term id={TERMS[m.label]}>{m.label}</Term> : m.label}</dt>
            <dd className={`mt-0.5 truncate font-mono text-sm font-medium tabular-nums ${m.value === null ? "text-muted-foreground" : "text-foreground"}`}>{m.value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </motion.section>
  );
};

export default QuoteMetrics;
