import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";

export type TrendSeries = { key: string; name: string; color?: string };
type Row = { x: string } & Record<string, string | number | null>;

type Props = {
  data: Row[];
  series: TrendSeries[];
  kind?: "line" | "step" | "bar";
  formatX: (x: string) => string;
  formatY: (v: number) => string;
  /** Shorter wording for the y-axis, where the tooltip's would wrap on a phone. */
  formatTick?: (v: number) => string;
  /** Names the chart for screen readers; the numbers are always in a table or text nearby. */
  label: string;
  height?: number;
  domain?: [number | "auto" | "dataMin", number | "auto" | "dataMax"];
  zeroLine?: boolean;
};

/** One-axis chart on the shared chart-kit palette: lines, steps or bars, every series in the same unit. */
export default function TrendChart({ data, series, kind = "line", formatX, formatY, formatTick = formatY, label, height = 220, domain, zeroLine = false }: Props) {
  const common = { data, margin: { top: 6, right: 8, left: 0, bottom: 0 } };
  const yWidth = yAxisWidth(data.flatMap((row) => series.map((s) => row[s.key])).map((v) => (typeof v === "number" ? v : null)), formatTick);
  const axes = (
    <>
      <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="x" tick={axisTick} tickLine={false} axisLine={false} minTickGap={32} tickFormatter={formatX} />
      <YAxis tick={axisTick} tickLine={false} axisLine={false} width={yWidth} domain={domain} tickFormatter={formatTick} />
      <Tooltip {...tooltipStyle} labelFormatter={(x: string) => formatX(x)} formatter={(v: unknown) => (typeof v === "number" ? formatY(v) : "—")} />
      {zeroLine && <ReferenceLine y={0} stroke={CHART.grid} />}
      {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
    </>
  );
  return (
    <div role="img" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {kind === "bar" ? (
          <BarChart {...common}>
            {axes}
            {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? CHART.series[i % CHART.series.length]} radius={[2, 2, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        ) : (
          <LineChart {...common}>
            {axes}
            {series.map((s, i) => (
              <Line key={s.key} dataKey={s.key} name={s.name} type={kind === "step" ? "stepAfter" : "monotone"} stroke={s.color ?? CHART.series[(i + 2) % CHART.series.length]} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            ))}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
