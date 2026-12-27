import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { monthTicks } from "@/lib/index-performance";
import { alignGrowth, type GrowthLine } from "@/lib/world-instruments";

const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
/** Joined by a no-break space: the axis breaks a label at an ordinary one. */
const axisRupees = (v: number) => (v >= 1e7 ? `₹${Number((v / 1e7).toFixed(2))}\u00a0cr` : `₹${Number((v / 1e5).toFixed(2))}\u00a0lakh`);
const AXIS_PX = 68;
const monthLabel = (month: string) => new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** Five at most: four companies and the Nifty. The dashes tell them apart without colour. */
const COLORS = [CHART.primary, CHART.accent, CHART.muted, CHART.series[0], CHART.series[3]];
const DASHES = [undefined, "5 4", "2 3", "10 3", "8 3 2 3"];

/** What ₹1 lakh became month by month, the currency's move included, beside the Nifty 50. */
export default function LakhGrowth({ lines }: { lines: GrowthLine[] }) {
  const rows = alignGrowth(lines);
  if (rows.length < 2) return null;
  const last = rows[rows.length - 1];
  const data = rows.map((r) => ({ month: r.month, ...Object.fromEntries(r.values.map((v, i) => [`v${i}`, v])) }));
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <p className="text-sm text-muted-foreground">₹1,00,000 at the end of {monthLabel(rows[0].month)} would be worth, by {monthLabel(last.month)}:</p>
      <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
        {lines.map((l, i) => (
          <li key={l.name}>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><svg width="20" height="4" aria-hidden="true"><line x1="0" y1="2" x2="20" y2="2" stroke={COLORS[i]} strokeWidth="2" strokeDasharray={DASHES[i]} /></svg>{l.name}</span>
            <span className="block text-xl font-bold tabular-nums">{rupees(last.values[i])}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="month" ticks={monthTicks(rows.map((r) => r.month))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis domain={[0, "auto"]} tick={axisTick} tickFormatter={axisRupees} width={AXIS_PX} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: number, name: string) => [rupees(v), name]} />
            {lines.map((l, i) => <Line key={l.name} dataKey={`v${i}`} name={l.name} type="monotone" stroke={COLORS[i]} strokeDasharray={DASHES[i]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">In rupees at each month's exchange rate, before dividends, tax and charges.</p>
    </Card>
  );
}
