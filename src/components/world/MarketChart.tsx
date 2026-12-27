import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CHART, EmptyState, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";
import { LOCAL, changeText, getMarketCloses, rowFigure, type ChartRange, type MarketRow } from "@/lib/market-pages";
import { isPrerender } from "@/lib/prerender";

const RANGES: { key: ChartRange; label: string; words: string }[] = [
  { key: "1y", label: "1Y", words: "1 year" }, { key: "5y", label: "5Y", words: "5 years" }, { key: "10y", label: "10Y", words: "10 years" },
];
const yearLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

/** Coins and futures have no dividends to leave out. */
const PAYS_NOTHING = /(-USD|=F)$/;

/** One instrument's closes over one, five or ten years, in its own currency. */
export default function MarketChart({ rows }: { rows: MarketRow[] }) {
  const choices = rows.filter((r) => r.history);
  const [symbol, setSymbol] = useState(choices[0]?.symbol ?? "");
  const [range, setRange] = useState<ChartRange>("1y");
  const pick = choices.find((r) => r.symbol === symbol) ?? choices[0];
  const query = useQuery({
    queryKey: ["market-closes", pick?.symbol, range],
    queryFn: () => getMarketCloses(pick!.symbol, range),
    enabled: !!pick && !isPrerender(),
    staleTime: 60 * 60_000,
    retry: 1,
  });
  const data = useMemo(() => (query.data?.closes ?? []).map(([date, close]) => ({ date, close })), [query.data]);
  if (!pick) return null;

  const show = (v: number) => rowFigure({ ...pick, last: v }, LOCAL, undefined).main;
  // The axis and tooltip read in the same whole units the table does.
  const first = data[0];
  const last = data[data.length - 1];
  const change = !first || !last ? null : pick.kind === "yield" ? last.close - first.close : (last.close / first.close - 1) * 100;
  const words = RANGES.find((r) => r.key === range)!.words;
  const paysDividends = (pick.kind === "price" || pick.kind === "index") && !PAYS_NOTHING.test(pick.symbol);

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {choices.length > 1 ? (
          <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
            <span className="text-muted-foreground">Chart</span>
            <select value={pick.symbol} onChange={(e) => setSymbol(e.target.value)} className="h-11 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
              {choices.map((r) => <option key={r.symbol} value={r.symbol}>{r.name}</option>)}
            </select>
          </label>
        ) : <span className="text-sm font-medium">{pick.name}</span>}
        <div role="group" aria-label="Chart range" className={segmentTrack}>
          {RANGES.map((r) => (
            <button key={r.key} type="button" aria-pressed={range === r.key} className={segmentItem(range === r.key)} onClick={() => setRange(r.key)}>{r.label}</button>
          ))}
        </div>
      </div>
      <p className="mt-4 min-h-8 text-sm text-muted-foreground">
        {last && first && (
          <>
            <span className="text-2xl font-bold tabular-nums text-foreground">{show(last.close)}</span>
            <span className="ml-2">{changeText(change, pick.kind)} since {shortDate(first.date)}</span>
          </>
        )}
      </p>
      <div className="mt-3 h-72">
        {query.isError || (query.isSuccess && data.length < 2) ? <EmptyState text={`The ${words} chart of ${pick.name} could not be loaded.`} /> : data.length < 2 ? <Skeleton className="h-full w-full" /> : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="date" ticks={monthTicks(data.map((d) => d.date))} tick={axisTick} tickFormatter={yearLabel} tickLine={false} axisLine={false} />
              <YAxis domain={["auto", "auto"]} tick={axisTick} tickFormatter={show} width={yAxisWidth(data.map((d) => d.close), show)} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [show(v), pick.name]} />
              <Area dataKey="close" type="monotone" stroke={CHART.primary} strokeWidth={2} fill={CHART.primary} fillOpacity={0.1} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{range === "1y" ? "Daily" : range === "5y" ? "Weekly" : "Monthly"} closes{paysDividends ? " in the local currency, before dividends unless the name says otherwise" : ""}.</p>
    </Card>
  );
}
