import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import { yieldScale, type TreasuryCurve as Curve } from "@/lib/market-pages";

const percent = (v: number | null) => (v === null ? "—" : `${v.toFixed(2)}%`);

/** The US Treasury's own daily curve against a month and a year earlier. */
export default function TreasuryCurve({ curve }: { curve: Curve }) {
  const stackRef = useStackTable();
  const scale = yieldScale(curve.points.flatMap((p) => [p.latest, p.month_ago, p.year_ago]));
  const lines = [
    { key: "latest", name: shortDate(curve.as_of), color: CHART.primary, dash: undefined },
    ...(curve.month_ago ? [{ key: "month_ago", name: shortDate(curve.month_ago), color: CHART.series[1], dash: "5 4" }] : []),
    ...(curve.year_ago ? [{ key: "year_ago", name: shortDate(curve.year_ago), color: CHART.muted, dash: "2 3" }] : []),
  ];
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-label="Lines on the chart">
        {lines.map((l) => (
          <li key={l.key} className="inline-flex items-center gap-1.5">
            <svg width="20" height="4" aria-hidden="true"><line x1="0" y1="2" x2="20" y2="2" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash} /></svg>{l.name}
          </li>
        ))}
      </ul>
      <div className="mt-3 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curve.points} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis domain={[scale[0], scale[scale.length - 1]]} ticks={scale} tick={axisTick} tickFormatter={(v: number) => `${v.toFixed(1)}%`} width={48} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} formatter={(v: number, name: string) => [percent(v), name]} />
            {lines.map((l) => <Line key={l.key} dataKey={l.key} name={l.name} type="monotone" stroke={l.color} strokeWidth={2} strokeDasharray={l.dash} dot={false} connectNulls isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer py-2 font-medium">All maturities as a table</summary>
        <table aria-label="Yield at every maturity" ref={stackRef} className="stack-table mt-2 w-full">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 text-left font-medium">Maturity</th>
              {lines.map((l) => <th key={l.key} scope="col" className="py-2 text-right font-medium">{l.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {curve.points.map((p) => (
              <tr key={p.label} className="border-t">
                <th scope="row" className="py-1.5 text-left font-normal">{p.label}</th>
                {lines.map((l) => <td key={l.key} className="py-1.5 text-right tabular-nums">{percent(p[l.key as "latest" | "month_ago" | "year_ago"])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Card>
  );
}
