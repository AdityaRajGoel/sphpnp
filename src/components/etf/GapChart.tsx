import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { CLOSE_PCT, type Gap } from "@/lib/etf-page";
import { signedPercent } from "@/lib/format-market";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";

const tickLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const axisLabel = (v: number) => signedPercent(v, 1);

/** Each day's closing price above or below that day's NAV; the band is half a percent either way. */
export default function GapChart({ gaps, name }: { gaps: Gap[]; name: string }) {
  const first = gaps[0], last = gaps[gaps.length - 1];
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="h-56" role="img" aria-label={`${name}: closing price against NAV, ${shortDate(first.date)} to ${shortDate(last.date)}, last ${signedPercent(last.pct)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={gaps} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <ReferenceArea y1={-CLOSE_PCT} y2={CLOSE_PCT} fill={CHART.primary} fillOpacity={0.08} ifOverflow="hidden" />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <XAxis dataKey="date" ticks={monthTicks(gaps.map((g) => g.date))} tick={axisTick} tickFormatter={tickLabel} tickLine={false} axisLine={false} />
            <YAxis domain={["auto", "auto"]} tick={axisTick} tickFormatter={axisLabel} width={yAxisWidth(gaps.map((g) => g.pct), axisLabel)} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [signedPercent(v), "Against NAV"]} />
            <Line dataKey="pct" type="linear" stroke={CHART.primary} strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
