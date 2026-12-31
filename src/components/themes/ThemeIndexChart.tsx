import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { signedPercent } from "@/lib/format-market";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";
import { loadIndexHistory } from "@/lib/market-lists";
import { levelTicks, rebased } from "@/lib/themes";

const HOUR = 60 * 60_000;
const YEAR_MS = 365 * 86_400_000;
/** A gap of a few closed days at the start still makes a year. */
const YEAR_SLACK_MS = 10 * 86_400_000;
const NIFTY = "NIFTY 50";
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

/** The field's own NSE index beside the Nifty 50, both starting at 100 a year ago, or on the index's first day if it is younger. */
export default function ThemeIndexChart({ index }: { index: string }) {
  const own = useQuery({ queryKey: ["index-history", index], queryFn: () => loadIndexHistory(index), staleTime: HOUR });
  const nifty = useQuery({ queryKey: ["index-history", NIFTY], queryFn: () => loadIndexHistory(NIFTY), staleTime: HOUR });
  const line = useMemo(() => {
    const last = own.data?.at(-1)?.trade_date;
    if (!last || !nifty.data) return [];
    return rebased(own.data!, nifty.data, new Date(Date.parse(`${last}T00:00:00Z`) - YEAR_MS).toISOString().slice(0, 10));
  }, [own.data, nifty.data]);
  const end = line.at(-1);
  if (!end || line.length < 2) return null;
  const ticks = levelTicks(line.flatMap((d) => [d.theme, d.nifty]));
  const summary = `${index} ${signedPercent(end.theme - 100, 1)}, Nifty 50 ${signedPercent(end.nifty - 100, 1)}`;
  const isYear = Date.parse(end.date) - Date.parse(line[0].date) >= YEAR_MS - YEAR_SLACK_MS;
  const over = `${isYear ? "Over a year" : `Since ${shortDate(line[0].date)}, the first day we hold`}: ${summary}.`;
  const pe = own.data?.at(-1)?.pe;
  return (
    <section aria-labelledby="index-chart" className="mt-12">
      <SectionHeader compact id="index-chart" title={`${index} beside the Nifty 50`} description={over} />
      <Card className="mt-4 p-4 sm:p-5">
        <ul aria-label="Lines" className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {[[index, CHART.primary], ["Nifty 50", CHART.muted]].map(([name, color]) => <li key={name} className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-5" style={{ background: color }} />{name}</li>)}
        </ul>
        <div className="mt-3 h-64" role="img" aria-label={`Line chart. ${over}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={line} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="date" ticks={monthTicks(line.map((d) => d.date))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} />
              <YAxis domain={[ticks[0], ticks.at(-1)!]} ticks={ticks} tick={axisTick} width={40} tickLine={false} axisLine={false} tickFormatter={(v: number) => v.toFixed(0)} />
              <ReferenceLine y={100} stroke={CHART.axis} strokeOpacity={0.5} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number, name: string) => [v.toFixed(1), name]} />
              <Line dataKey="nifty" name="Nifty 50" type="monotone" stroke={CHART.muted} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line dataKey="theme" name={index} type="monotone" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-3 text-xs text-muted-foreground"><span>Both start at 100. Dividends are not included. NSE index closes to {shortDate(end.date)}.</span>{pe ? <>{" "}<span>The index trades at {pe.toFixed(1)} times earnings.</span></> : null}</p>
      </Card>
    </section>
  );
}
