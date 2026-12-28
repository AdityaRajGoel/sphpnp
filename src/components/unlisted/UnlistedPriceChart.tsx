import { useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { CHART_RANGES, endWithEstimate, priceRange, rangeSummary, spacedMonthTicks, type ChartRange, type PricePoint } from "@/lib/unlisted-chart";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { formatSharePrice } from "@/lib/unlisted-format";
import { UNLISTED_CHART_HEIGHT } from "@/components/unlisted/unlisted-chart-size";
import { signedPercent } from "@/lib/format-market";


const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const tickDate = (iso: string, multiYear: boolean) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", multiYear ? { month: "short", year: "numeric", timeZone: "UTC" } : { month: "short", year: "2-digit", timeZone: "UTC" });
const price = formatSharePrice;
const axisPrice = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: n < 100 ? 1 : 0 })}`;
const signedPct = (n: number) => signedPercent(n, 1);

function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-base font-semibold tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

/**
 * The estimated market price over 1, 3 or all years: the range's first and latest price
 * with the change, its high and low with their dates, and an area chart with a date axis,
 * a rupee axis and a hover read-out. Neutral colours only: an estimate is not a signal.
 */
export default function UnlistedPriceChart({ series: rawSeries, companyName, estimate = null }: { series: PricePoint[]; companyName: string; estimate?: { date: string; price: number } | null }) {
  const series = useMemo(() => endWithEstimate(rawSeries, estimate), [rawSeries, estimate]);
  const [picked, setPicked] = useState<ChartRange>("1y");
  // Only offer the longer views when the history actually reaches further back.
  const ranges = useMemo(() => {
    const year = priceRange(series, "1y").length;
    return CHART_RANGES.filter((r) => r.id === "1y" || priceRange(series, r.id).length > year);
  }, [series]);
  // A range this company's history cannot fill falls back to a year, so one button is always pressed.
  const range: ChartRange = ranges.some((r) => r.id === picked) ? picked : "1y";
  const gradientId = useId().replace(/:/g, "");
  const points = useMemo(() => priceRange(series, range), [series, range]);
  const summary = useMemo(() => rangeSummary(points), [points]);
  const data = useMemo(() => points.map(([x, p]) => ({ x, p })), [points]);
  const isMobile = useIsMobile();
  const ticks = useMemo(() => spacedMonthTicks(data.map((d) => d.x), isMobile ? 4 : 6), [data, isMobile]);
  const multiYear = range !== "1y";
  // Wide enough for the longest rupee label ("₹1,25,000"), at about 7px a character.
  const axisWidth = Math.max(44, axisPrice(summary?.high.price ?? 0).length * 7 + 8);
  if (!summary) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="chart-h" className="text-h3">Estimated market price</h2>
        {ranges.length > 1 && (
          <div role="group" aria-label="Chart range" className="inline-flex rounded-lg border bg-card p-0.5">
            {ranges.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={range === r.id}
                onClick={() => setPicked(r.id)}
                className={cn(
                  "min-h-9 min-w-11 rounded-md px-3 text-sm font-medium transition-colors",
                  range === r.id ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <Fact label="Last on chart" value={price(summary.last.price)} note={longDate(summary.last.date)} />
        <Fact label={`Change since ${longDate(summary.first.date)}`} value={signedPct(summary.changePct)} note={`from ${price(summary.first.price)}`} />
        <Fact label="Range high" value={price(summary.high.price)} note={longDate(summary.high.date)} />
        <Fact label="Range low" value={price(summary.low.price)} note={longDate(summary.low.date)} />
      </dl>

      <div
        role="img"
        aria-label={`${companyName} estimated market price from ${longDate(summary.first.date)} to ${longDate(summary.last.date)}: ${price(summary.first.price)} to ${price(summary.last.price)}, high ${price(summary.high.price)}, low ${price(summary.low.price)}`}
        style={{ height: UNLISTED_CHART_HEIGHT }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.primary} stopOpacity={0.22} />
                <stop offset="100%" stopColor={CHART.primary} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="x" ticks={ticks} interval={0} padding={{ left: 24, right: 8 }} tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(x: string) => tickDate(x, multiYear)} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} width={axisWidth} domain={["auto", "auto"]} tickFormatter={axisPrice} />
            <Tooltip
              {...tooltipStyle}
              cursor={{ stroke: CHART.muted, strokeDasharray: "3 3" }}
              labelFormatter={(x: string) => longDate(x)}
              formatter={(v: unknown) => [typeof v === "number" ? price(v) : "—", "Estimated price"]}
            />
            <Area type="monotone" dataKey="p" stroke={CHART.primary} strokeWidth={2} fill={`url(#${gradientId})`} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">
        Estimates from dealer quotes, one a day; unlisted shares have no exchange price. Contact us for the live price.
      </p>
    </div>
  );
}
