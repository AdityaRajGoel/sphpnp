import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { linkWords, type Correlation } from "@/lib/beside-commodity";
import { loadBeside } from "@/lib/beside-commodity-load";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";

const STALE_MS = 60 * 60_000;
const monthTick = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

function Figure({ label, link }: { label: string; link: Correlation }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums">{link.value.toFixed(2)}</dd>
      <dd className="text-sm">{linkWords(link.value)}</dd>
      <dd className="text-xs text-muted-foreground">{`From ${link.weeks} weekly moves`}</dd>
    </div>
  );
}

/**
 * For a company whose BSE line is a commodity with stored daily prices: the share beside
 * that commodity and the dollar. Renders nothing otherwise. It loads below the fold and
 * only some companies have it, so it holds no space while it asks.
 */
export default function BesideCommodity({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["beside-commodity", symbol], queryFn: () => loadBeside(symbol), staleTime: STALE_MS });
  if (!data) return null;
  const { commodity, comparison } = data;
  const lines = [
    { key: "share", name: symbol, color: CHART.primary },
    { key: "commodity", name: commodity.name, color: CHART.accent },
  ];
  return (
    <section aria-labelledby="beside-commodity" className="scroll-mt-28">
      <SectionHeader compact id="beside-commodity" title="Beside its commodity and the dollar" className="mb-3"
        description={`The share and ${commodity.name}, both set to 100 on ${shortDate(comparison.from)}.`} />
      <Card className="min-w-0 p-4 sm:p-5">
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-2">
              <span className="h-0.5 w-5" style={{ background: l.color }} aria-hidden="true" />
              <span translate={l.key === "share" ? "no" : undefined}>{l.name}</span>
              <span className="tabular-nums text-muted-foreground">{comparison.chart[comparison.chart.length - 1][l.key as "share" | "commodity"].toFixed(1)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 h-64" role="img" aria-label={`${symbol} and ${commodity.name}, week by week from ${shortDate(comparison.from)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={comparison.chart} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="date" ticks={monthTicks(comparison.chart.map((p) => p.date))} tick={axisTick} tickFormatter={monthTick} tickLine={false} axisLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisTick} width={40} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number, name: string) => [v.toFixed(1), name]} />
              {lines.map((l) => <Line key={l.key} dataKey={l.key} name={l.name} type="monotone" stroke={l.color} strokeWidth={2} dot={false} isAnimationActive={false} />)}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Figure label={`Correlation with ${commodity.name}`} link={comparison.commodity} />
          {comparison.dollar && <Figure label="Correlation with the US dollar in rupees" link={comparison.dollar} />}
        </dl>
        <p className="mt-3 max-w-prose text-sm text-muted-foreground">
          A correlation runs from -1 to 1. Near 1, the two mostly rose and fell in the same weeks. Near 0, there was little connection. It does not show that one moves the other.
        </p>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">{`Source: NSE closing prices to ${shortDate(comparison.to)}, adjusted for splits and bonuses. ${commodity.source}. Dollar rate from EODHD. Not investment advice.`}</p>
    </section>
  );
}
