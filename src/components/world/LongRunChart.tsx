import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CHART, EmptyState, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { annualised, monthTicks } from "@/lib/index-performance";
import { globalHistory, shortDate } from "@/lib/market-data";
import { GLOBAL_TICKERS } from "../../../supabase/functions/_shared/eodhd";
import { signedPercent } from "@/lib/format-market";

const RANGES = [{ key: "1Y", years: 1 }, { key: "5Y", years: 5 }, { key: "10Y", years: 10 }] as const;
type RangeKey = (typeof RANGES)[number]["key"];
// Gold and silver are stored from Sep 2025 only, so they have no long-run view.
const LONG_RUN = GLOBAL_TICKERS.filter((t) => !t.ticker.startsWith("XA"));

const yearLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const level = (v: number, unit: string) =>
  unit === "percent" ? `${v.toFixed(2)}%` : unit === "rupees" ? `₹${v.toFixed(2)}` : `${unit === "dollars" ? "$" : ""}${v.toLocaleString("en-US", unit === "dollars" ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
const pct = (v: number | null) => (v === null ? "—" : signedPercent(v, 1));
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");
const yearsAgo = (years: number) => new Date(Date.now() - years * 365.25 * 86_400_000).toISOString().slice(0, 10);

/** Ten years of one market, with its annualised return over 1, 3, 5 and 10 years. */
export default function LongRunChart() {
  const [ticker, setTicker] = useState("GSPC.INDX");
  const [range, setRange] = useState<RangeKey>("5Y");
  const pick = LONG_RUN.find((t) => t.ticker === ticker) ?? LONG_RUN[0];
  const history = useQuery({ queryKey: ["global-history", ticker], queryFn: () => globalHistory(ticker, yearsAgo(10.1)), staleTime: 6 * 60 * 60_000 });
  const all = useMemo(() => (history.data ?? []).map((b) => ({ trade_date: b.trade_date, close: b.close })), [history.data]);
  const shown = useMemo(() => {
    const cutoff = yearsAgo(RANGES.find((r) => r.key === range)!.years);
    return all.filter((b) => b.trade_date >= cutoff);
  }, [all, range]);
  // Rates are levels, not prices: a "return" on a yield would mislead.
  const isRate = pick.unit === "percent";
  const cagr = isRate ? [] : [1, 3, 5, 10].map((y) => ({ years: y, pct: annualised(all, y) }));

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
          <span className="text-muted-foreground">Market</span>
          <select value={ticker} onChange={(e) => setTicker(e.target.value)} className="h-9 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm font-medium">
            {LONG_RUN.map((t) => <option key={t.ticker} value={t.ticker}>{t.name}</option>)}
          </select>
        </label>
        <div role="group" aria-label="Chart range" className={segmentTrack}>
          {RANGES.map((r) => (
            <button key={r.key} type="button" aria-pressed={range === r.key} className={segmentItem(range === r.key)} onClick={() => setRange(r.key)}>{r.key}</button>
          ))}
        </div>
      </div>
      {history.isLoading ? <Skeleton className="mt-4 h-72 w-full" /> : shown.length < 2 ? (
        <div className="mt-4"><EmptyState text={`No stored history for ${pick.name} yet.`} /></div>
      ) : (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            <span className="text-2xl font-bold tabular-nums text-foreground">{level(shown[shown.length - 1].close, pick.unit)}</span>
            <span className="ml-2">close {shortDate(shown[shown.length - 1].trade_date)}</span>
          </p>
          <div className="mt-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={shown} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
                <XAxis dataKey="trade_date" ticks={monthTicks(shown.map((d) => d.trade_date))} tick={axisTick} tickFormatter={yearLabel} tickLine={false} axisLine={false} />
                <YAxis domain={["auto", "auto"]} tick={axisTick} tickFormatter={(v: number) => level(v, pick.unit)} width={72} tickLine={false} axisLine={false} />
                <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [level(v, pick.unit), pick.name]} />
                <Area dataKey="close" type="monotone" stroke={CHART.primary} strokeWidth={2} fill={CHART.primary} fillOpacity={0.1} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {cagr.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Annualised returns">
              {cagr.map((c) => (
                <li key={c.years} className="rounded-md px-3 py-2 text-center bg-card">
                  <span className="block text-[0.6875rem] text-muted-foreground">{c.years === 1 ? "1 year" : `${c.years} years, annualised`}</span>
                  <span className={`block text-sm font-semibold tabular-nums ${tone(c.pct)}`}>{pct(c.pct)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted-foreground">In the market's own currency, before dividends. Past returns say nothing certain about future ones.</p>
        </>
      )}
    </Card>
  );
}
