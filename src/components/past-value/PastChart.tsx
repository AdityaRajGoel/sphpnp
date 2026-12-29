import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { monthTicks } from "@/lib/index-performance";
import { nameOf } from "@/lib/moves-together-data";
import type { Run } from "@/lib/past-value";
import { LINE_COLORS, LINE_DASHES, axisRupees, monthLabel, rupees } from "./format";

const AXIS_PX = 68;
const PAID = "Money put in";

function Key({ color, dash, name, own = false }: { color: string; dash?: string; name: string; own?: boolean }) {
  return (
    <li className="flex items-center gap-1.5 text-xs text-foreground">
      <svg width="22" height="4" aria-hidden="true"><line x1="0" y1="2" x2="22" y2="2" stroke={color} strokeWidth="2.5" strokeDasharray={dash} /></svg>
      <span translate={own ? undefined : "no"}>{name}</span>
    </li>
  );
}

export default function PastChart({ run }: { run: Run }) {
  const data = run.points.map((p) => ({ month: p.month, paid: p.invested, ...Object.fromEntries(p.values.map((v, i) => [`v${i}`, v])) }));
  const names = run.results.map((r) => nameOf(r.symbol));
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {names.map((n, i) => <Key key={n} name={n} color={LINE_COLORS[i]} dash={LINE_DASHES[i]} />)}
        <Key name={PAID} color={CHART.muted} own />
      </ul>
      <div className="mt-4 h-72" role="img" aria-label={`Line chart of the value at each month end from ${monthLabel(run.points[0].month)} to ${monthLabel(run.points[run.points.length - 1].month)}, against the money put in`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="month" ticks={monthTicks(run.points.map((p) => p.month))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis domain={[0, "auto"]} tick={axisTick} tickFormatter={axisRupees} width={AXIS_PX} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: number, name: string) => [rupees(v), name]} />
            <Line dataKey="paid" name={PAID} type="linear" stroke={CHART.muted} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            {names.map((n, i) => <Line key={n} dataKey={`v${i}`} name={n} type="monotone" stroke={LINE_COLORS[i]} strokeDasharray={LINE_DASHES[i]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
