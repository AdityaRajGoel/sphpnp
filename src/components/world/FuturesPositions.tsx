import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";
import type { GasStorage, Positions } from "@/lib/world-instruments";

const contracts = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("en-US")}`;
const thousands = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(Math.round(v / 1000))}k`;
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

/** Who holds the US futures: speculators against producers and users, from the CFTC's weekly report. */
export default function FuturesPositions({ name, weeks }: { name: string; weeks: Positions[] }) {
  const latest = weeks[weeks.length - 1];
  const before = weeks[weeks.length - 2];
  if (!latest) return null;
  const data = weeks.map(([week, , long, short]) => ({ week, net: long - short }));
  const [, open, fundsLong, fundsShort, tradeLong, tradeShort] = latest;
  const net = fundsLong - fundsShort;
  const change = before ? net - (before[2] - before[3]) : null;
  const rows: [string, number, number][] = [["Funds and other speculators", fundsLong, fundsShort], ["Producers, users and dealers", tradeLong, tradeShort]];
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
      <Card className="overflow-hidden p-0 lg:self-start">
        <table className="w-full text-sm">
          <caption className="px-4 pb-1 pt-4 text-left text-xs text-muted-foreground">Contracts held on {shortDate(latest[0])}</caption>
          <thead className="text-muted-foreground"><tr><th scope="col" className="px-4 py-2 text-left font-medium">Who</th><th scope="col" className="px-2 py-2 text-right font-medium">Long</th><th scope="col" className="px-4 py-2 text-right font-medium">Short</th></tr></thead>
          <tbody>
            {rows.map(([label, long, short]) => <tr key={label} className="border-t"><th scope="row" className="px-4 py-2 text-left font-normal">{label}</th><td className="px-2 py-2 text-right font-medium tabular-nums">{contracts(long)}</td><td className="px-4 py-2 text-right font-medium tabular-nums">{contracts(short)}</td></tr>)}
            <tr className="border-t"><th scope="row" className="px-4 py-2 text-left font-normal">All open contracts</th><td colSpan={2} className="px-4 py-2 text-right font-medium tabular-nums">{contracts(open)}</td></tr>
          </tbody>
        </table>
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">
          Speculators held {contracts(Math.abs(net))} more {net >= 0 ? "long" : "short"} contracts than {net >= 0 ? "short" : "long"} ones{change !== null && change !== 0 ? `, a net position ${contracts(Math.abs(change))} ${change > 0 ? "higher" : "lower"} than the week before` : ""}.
        </p>
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="text-sm font-semibold">Speculators' net position over two years</h3>
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="week" ticks={monthTicks(weeks.map((w) => w[0]))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickFormatter={thousands} width={yAxisWidth(data.map((d) => d.net), thousands)} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke={CHART.axis} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [contracts(v), "Long minus short"]} />
              <Line dataKey="net" type="monotone" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{name} futures traded in the United States only. Source: US Commodity Futures Trading Commission, weekly.</p>
      </Card>
    </div>
  );
}

const bcf = (v: number) => `${v.toLocaleString("en-US")} billion cubic feet`;
/** How much gas US stores hold against last year and the five-year average. */
export function GasInStorage({ gas }: { gas: GasStorage }) {
  const against = (other: number | null) => (other ? `${Math.abs((gas.stock / other - 1) * 100).toFixed(1)}% ${gas.stock >= other ? "above" : "below"}` : null);
  const [year, average] = [against(gas.year_ago), against(gas.five_year)];
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-xl font-bold tabular-nums">{bcf(gas.stock)}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        In underground storage in the United States on {shortDate(gas.week)}{gas.change !== null && `, ${bcf(Math.abs(gas.change))} ${gas.change < 0 ? "less" : "more"} than the week before`}.
        {year && ` That is ${year} the same week last year`}{year && average && ` and ${average} the five-year average`}{year && "."}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">Source: US Energy Information Administration, Weekly Natural Gas Storage Report.</p>
    </Card>
  );
}
