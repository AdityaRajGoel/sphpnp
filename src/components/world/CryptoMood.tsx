import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { monthTicks } from "@/lib/index-performance";
import { shortDate } from "@/lib/market-data";
import type { Mood } from "@/lib/world-instruments";

/** The index's own bands. */
export const moodWord = (value: number): string => (value < 25 ? "Extreme fear" : value < 47 ? "Fear" : value < 55 ? "Neutral" : value < 76 ? "Greed" : "Extreme greed");
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

/** The crypto Fear & Greed index over the past year. A description of the market's mood, not a signal. */
export default function CryptoMood({ mood }: { mood: Mood }) {
  const latest = mood[mood.length - 1];
  if (!latest) return null;
  const ago = (days: number) => mood[mood.length - 1 - days]?.[1];
  const past: [string, number | undefined][] = [["Yesterday", ago(1)], ["A week ago", ago(7)], ["A month ago", ago(30)], ["A year ago", ago(365)]];
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <p>
          <span className="text-3xl font-bold tabular-nums">{latest[1]}</span><span className="ml-1 text-sm text-muted-foreground">out of 100</span>
          <span className="block text-sm font-medium">{moodWord(latest[1])}, {shortDate(latest[0])}</span>
        </p>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {past.map(([label, value]) => value !== undefined && <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
      </div>
      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={mood.map(([date, value]) => ({ date, value }))} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="date" ticks={monthTicks(mood.map((m) => m[0]))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={axisTick} width={36} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => shortDate(iso)} formatter={(v: number) => [`${v} (${moodWord(v)})`, "Index"]} />
            <Line dataKey="value" type="monotone" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Fear & Greed Index by <a className="underline underline-offset-4 hover:text-secondary" href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">alternative.me</a>, worked out from price swings, trading volume, social media and search trends. It describes the mood of the market and says nothing about what prices will do.
      </p>
    </Card>
  );
}
