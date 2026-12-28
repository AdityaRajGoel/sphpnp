import type { ReactNode } from "react";
import SectionHeader from "@/components/ui/section-header";

/**
 * One colour language for every chart on the site. Gains and buying are the
 * theme's green, losses and selling its red - those two mean something and are
 * used for nothing else. Everything that is merely "a series" takes the four
 * --chart-* steps from index.css, in that fixed order, which were checked for
 * colour-vision deficiency against the card surface in both themes. The subject
 * series of a chart is --chart-3 (the blue), so it never reads as a gain.
 *
 * Two measures on different scales are never put on two y-axes: the chart
 * splits into stacked panels sharing the x-axis (see ExchangeHistory, StockFnO).
 */
export const CHART = {
  up: "hsl(var(--secondary))",
  down: "hsl(var(--destructive))",
  series: ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))"] as const,
  primary: "hsl(var(--chart-3))",
  accent: "hsl(var(--chart-2))",
  muted: "hsl(var(--muted-foreground))",
  grid: "hsl(var(--border))",
  axis: "hsl(var(--muted-foreground))",
};

export const axisTick = { fill: CHART.axis, fontSize: 11 };

/** Width of an 11px tick character, and the smallest y-axis the charts used before sizing. */
const TICK_CHAR_PX = 7;
const MIN_Y_AXIS_PX = 44;

/**
 * Y-axis width that fits the longest tick label. The axis rounds its ends outward
 * (-16,234 is drawn as -17,000 or -20,000), so the extremes are rounded up to their
 * leading digit before formatting. A fixed 44px clipped the minus off "-17,000" on
 * the FPI chart (21 Dec 2026), which then read as a positive number. The last tick can
 * also stand a whole step past the data: 6.3 beside -3.4 is drawn up to 12, a digit more.
 */
export function yAxisWidth(values: (number | null | undefined)[], format: (v: number) => string): number {
  const finite = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (finite.length === 0) return MIN_Y_AXIS_PX;
  const roundOut = (v: number) => {
    if (v === 0) return 0;
    const step = 10 ** Math.floor(Math.log10(Math.abs(v)));
    return Math.sign(v) * Math.ceil(Math.abs(v) / step) * step;
  };
  const low = Math.min(...finite), high = Math.max(...finite);
  const step = (high - low) / 2;
  const ends = [low, high, low < 0 ? low - step : low, high > 0 ? high + step : high];
  const longest = Math.max(...ends.map((v) => format(roundOut(v)).length));
  return Math.max(MIN_Y_AXIS_PX, longest * TICK_CHAR_PX + 4);
}

/** Heatmap cells: the loss red or gain green mixed into the neutral muted grey, by a signed step of -3..3. */
const DIVERGING_MIX = [0, 22, 40, 58];
export const divergingFill = (step: number) =>
  step === 0
    ? "hsl(var(--muted))"
    : `color-mix(in oklab, ${step > 0 ? CHART.up : CHART.down} ${DIVERGING_MIX[Math.min(3, Math.abs(step))]}%, hsl(var(--muted)))`;

export const tooltipStyle = {
  contentStyle: { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 12, boxShadow: "var(--shadow-2)", fontSize: 12, color: "hsl(var(--popover-foreground))" },
  labelStyle: { color: "hsl(var(--popover-foreground))", fontWeight: 600 },
  itemStyle: { color: "hsl(var(--popover-foreground))" },
  cursor: { fill: "hsl(var(--muted) / 0.5)" },
};

export function SectionHeading({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children?: ReactNode }) {
  return <SectionHeader compact as="h2" id={id} title={title} description={subtitle} action={children} />;
}

export function EmptyState({ text }: { text: string }) {
  return <p className="rounded-lg border-dashed p-6 text-center text-sm text-muted-foreground bg-card">{text}</p>;
}
