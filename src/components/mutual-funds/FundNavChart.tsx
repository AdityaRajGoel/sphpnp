import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CHART, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { navText } from "@/lib/fund-page";
import { signedPercent } from "@/lib/format-market";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";
import type { NavPoint } from "@/lib/sip-backtest";

const RANGES = [{ key: "1Y", years: 1 }, { key: "3Y", years: 3 }, { key: "5Y", years: 5 }, { key: "10Y", years: 10 }, { key: "All", years: 100 }] as const;
type RangeKey = (typeof RANGES)[number]["key"];
const DAY_MS = 86_400_000;
const MAX_POINTS = 400;

const since = (last: string, years: number) => new Date(Date.parse(`${last}T00:00:00Z`) - years * 365.25 * DAY_MS).toISOString().slice(0, 10);
const tickLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const axisLabel = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: v < 100 ? 1 : 0 })}`;
/** Fifteen years of days is more points than the chart has pixels: keep an even spread, and always the last. */
const thin = (navs: NavPoint[]): NavPoint[] => {
  const step = Math.ceil(navs.length / MAX_POINTS);
  return step <= 1 ? navs : navs.filter((_, i) => i % step === 0 || i === navs.length - 1);
};

/** A plan's NAV over time, with the change across the chosen range. */
export default function FundNavChart({ navs, name, label = "NAV" }: { navs: NavPoint[]; name: string; label?: string }) {
  const [range, setRange] = useState<RangeKey>("5Y");
  const last = navs[navs.length - 1];
  const ranges = RANGES.filter((r) => r.key === "All" || since(last.date, r.years) >= navs[0].date);
  const active = ranges.find((r) => r.key === range) ?? ranges[ranges.length - 1];
  const shown = useMemo(() => { const from = since(last.date, active.years); return navs.filter((n) => n.date >= from); }, [navs, last.date, active.years]);
  const points = useMemo(() => thin(shown), [shown]);
  const change = shown.length > 1 ? (last.nav / shown[0].nav - 1) * 100 : null;

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="mr-2 text-lg font-semibold tabular-nums text-foreground">{signedPercent(change)}</span>
          since {shortDate(shown[0].date)}
        </p>
        <div role="group" aria-label="Chart range" className={segmentTrack}>
          {ranges.map((r) => <button key={r.key} type="button" aria-pressed={active.key === r.key} className={segmentItem(active.key === r.key)} onClick={() => setRange(r.key)}>{r.key}</button>)}
        </div>
      </div>
      <div className="mt-3 h-72" role="img" aria-label={`${name}: ${label} from ${shortDate(shown[0].date)} to ${shortDate(last.date)}, ${navText(shown[0].nav)} to ${navText(last.nav)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="date" ticks={monthTicks(points.map((p) => p.date))} tick={axisTick} tickFormatter={tickLabel} tickLine={false} axisLine={false} />
            <YAxis domain={["auto", "auto"]} tick={axisTick} tickFormatter={axisLabel} width={yAxisWidth(points.map((p) => p.nav), axisLabel)} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [navText(v), label]} />
            <Area dataKey="nav" type="monotone" stroke={CHART.primary} strokeWidth={2} fill={CHART.primary} fillOpacity={0.1} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
