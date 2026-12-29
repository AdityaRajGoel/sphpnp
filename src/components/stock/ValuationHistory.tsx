import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { useStockMarketData } from "@/hooks/useStockMarketData";
import { istToday, shortDate } from "@/lib/market-data";
import { sectorPeers } from "@/lib/stock-peers";
import { buildValuationHistory, type ValuationHistory as History } from "@/lib/valuation-history";
import { loadLongCloses, loadValuationFilings } from "@/lib/valuation-history-data";
import { onTodaysShares } from "../../../supabase/functions/_shared/price-adjust";

const STALE_MS = 30 * 60_000;
const monthOf = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const one = (v: number) => v.toFixed(1);

function useValuationHistory(symbol: string, pe: number | null) {
  const today = istToday();
  const market = useStockMarketData(symbol);
  const filings = useQuery({ queryKey: ["valuation-filings", symbol], queryFn: () => loadValuationFilings(symbol), staleTime: STALE_MS });
  const long = useQuery({ queryKey: ["valuation-closes", symbol, today], queryFn: () => loadLongCloses(symbol, today), staleTime: STALE_MS });
  const history = useMemo(() => {
    const f = filings.data;
    if (!f || long.isPending) return null;
    // NSE's own daily closes, already loaded for this page, when the longer weekly series is not there.
    const bars = (market.data?.eod ?? []).filter((b) => b.exchange === "NSE")
      .map((b) => ({ ...b, open: null, prev_close: null }));
    const nse = onTodaysShares(bars, f.actions).map((b) => ({ date: b.trade_date, close: b.close }));
    const isLong = (long.data?.length ?? 0) > 0;
    const closes = (isLong ? long.data! : nse).filter((c) => c.date >= f.pricesFrom);
    const built = buildValuationHistory(f.quarters, closes, pe);
    if (!built) return null;
    // A weekly bar is dated to its Friday at the latest; the last session held may be earlier.
    const last = closes[closes.length - 1].date;
    const session = nse[nse.length - 1]?.date;
    return { built, source: f.source, prices: isLong ? "Yahoo Finance" : "NSE end-of-day files", asOf: session && session < last ? session : last };
  }, [filings.data, long.data, long.isPending, market.data, pe]);
  return { history, loading: market.isPending || filings.isPending || long.isPending };
}

function Figures({ h, pe, sector }: { h: History; pe: number | null; sector: number | null }) {
  const items = [
    { label: "Today", value: pe !== null && pe > 0 ? one(pe) : "No P/E" },
    { label: "Middle (median)", value: one(h.median) },
    { label: `Lowest, ${monthOf(h.low.date)}`, value: one(h.low.pe) },
    { label: `Highest, ${monthOf(h.high.date)}`, value: one(h.high.pe) },
    ...(sector === null ? [] : [{ label: "Sector median today", value: one(sector) }]),
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="text-base font-semibold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PeLine({ h }: { h: History }) {
  return (
    <div className="mt-4 h-56" role="img" aria-label={`P/E by week from ${monthOf(h.points[0].date)} to ${monthOf(h.points[h.points.length - 1].date)}, lowest ${one(h.low.pe)}, highest ${one(h.high.pe)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={h.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="date" tick={axisTick} tickLine={false} axisLine={false} minTickGap={32} tickFormatter={monthOf} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
          <Tooltip {...tooltipStyle} labelFormatter={(d: string) => shortDate(d)} formatter={(v: unknown) => (typeof v === "number" ? one(v) : "No P/E")} />
          <ReferenceLine y={h.median} stroke={CHART.muted} strokeDasharray="4 4" />
          <Line dataKey="pe" name="P/E" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * The share's P/E by week, beside its own middle, lowest and highest. Figures only:
 * no bands and no word on whether any level is high or low. `pe` is the P/E the page
 * header shows, so the two always agree.
 */
export default function ValuationHistory({ symbol, pe }: { symbol: string; pe: number | null }) {
  const upper = symbol.toUpperCase();
  const { history, loading } = useValuationHistory(upper, pe);
  const universe = useScreenerUniverse();

  if (loading) return <Skeleton className="h-[750px] w-full sm:h-[530px]" />;
  if (!history) return null;
  const { built: h, source, prices, asOf } = history;
  const quoted = pe !== null && pe > 0 ? pe : null;
  const span = `In the ${h.months} months we can work out, half the weeks were below ${one(h.median)}.`;
  const sentence = quoted === null
    ? `There is no P/E today: the last four quarters add up to a loss. ${span}`
    : `P/E is ${one(quoted)}. ${span}`;

  return (
    <section aria-labelledby="valuation-history-heading">
      <Card className="min-w-0 p-4 sm:p-5">
        <h2 id="valuation-history-heading" className="text-h3">Its price to earnings over time</h2>
        <p className="mt-2 text-sm">{sentence}</p>
        <p className="mt-1 text-xs text-muted-foreground">Price to earnings (P/E) is the share price divided by a year's earnings per share.</p>
        <PeLine h={h} />
        <p className="mt-1 text-xs text-muted-foreground">The dashed line is the middle (median) of the weeks shown.</p>
        <Figures h={h} pe={quoted} sector={sectorPeers(universe.data, upper)?.median.pe ?? null} />
        <div className="mt-4 space-y-1 text-xs text-muted-foreground">
          {h.losses.map((l) => (
            <p key={l.from}>{`No P/E from ${shortDate(l.from)} to ${shortDate(l.to)}: the four quarters then added up to a loss.`}</p>
          ))}
          <p>A one-time profit or loss can distort a P/E.</p>
          {quoted !== null && h.latest !== null && one(quoted) !== one(h.latest) && (
            <p>{`The line ends at ${one(h.latest)}. It uses filed earnings per share, which can differ from the earnings behind today's figure.`}</p>
          )}
          <p>Each week's price is divided by the earnings of the last four quarters filed by then, adjusted for bonus issues and splits.</p>
          <p>{`Source: prices from ${prices} to ${shortDate(asOf)}; quarterly results from ${source}.`}</p>
        </div>
      </Card>
    </section>
  );
}
