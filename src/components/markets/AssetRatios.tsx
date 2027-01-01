import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { RATIO_SYMBOLS, buildRatios, monthLabel, rangeOf, standingWords, type Ratio, type RatioId, type RatioInput, type StoredSeries } from "@/lib/asset-ratios";
import { globalHistory } from "@/lib/market-data";
import { supabase } from "@/integrations/supabase/client";

const STALE_MS = 60 * 60_000;
/** The stored monthly series start in January 2017. */
const RATES_SINCE = "2017-01-01";
const linkStyle = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary";

const number = (v: number, digits: number) => v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

type Copy = { title: string; format: (v: number) => string; meaning: string };
const COPY: Record<RatioId, Copy> = {
  "gold-silver": { title: "Gold measured in silver", format: (v) => `${number(v, 1)} g`, meaning: "Grams of silver that cost the same as one gram of gold. COMEX futures prices." },
  "nifty-gold": { title: "Nifty 50 measured in gold", format: (v) => `${number(v, 2)} g`, meaning: "Grams of gold that cost as many rupees as the Nifty 50 has points. Gold is the COMEX price in rupees, without import duty or GST." },
  "nifty-usd": { title: "Nifty 50 in US dollars", format: (v) => `$${number(v, 1)}`, meaning: "The Nifty 50 level divided by the rupees it takes to buy one US dollar." },
  "brent-rupees": { title: "Brent crude in rupees", format: (v) => `₹${number(v, 0)}`, meaning: "Rupees for one barrel: the Brent futures price in dollars times the dollar rate." },
  "gold-copper": { title: "Gold measured in copper", format: (v) => `${number(v, 2)} kg`, meaning: "Kilograms of copper that cost the same as one gram of gold. COMEX futures prices." },
};

async function loadInput(): Promise<RatioInput> {
  const symbols = [...new Set(Object.values(RATIO_SYMBOLS).flat())];
  const [stored, nifty, usdInr] = await Promise.all([
    (supabase.from("world_instruments" as never) as ReturnType<typeof supabase.from>)
      .select("symbol,last:stats->last,lastInr:stats->last_inr,asOf:stats->>as_of,growth:stats->growth").in("symbol", symbols),
    (supabase.from("index_valuation_daily" as never) as ReturnType<typeof supabase.from>)
      .select("trade_date,close").eq("index_name", "Nifty 50").order("trade_date", { ascending: false }).limit(15),
    globalHistory("USDINR.FOREX", RATES_SINCE),
  ]);
  if (stored.error) throw new Error(stored.error.message);
  if (nifty.error) throw new Error(nifty.error.message);
  return { instruments: (stored.data ?? []) as unknown as StoredSeries[], nifty: (nifty.data ?? []) as unknown as RatioInput["nifty"], usdInr };
}

function RatioCard({ ratio }: { ratio: Ratio }) {
  const range = rangeOf(ratio.points);
  if (!range) return null;
  const { title, format, meaning } = COPY[ratio.id];
  const figures = [
    { label: "Highest", value: format(range.high.value), note: monthLabel(range.high.month) },
    { label: "Lowest", value: format(range.low.value), note: monthLabel(range.low.month) },
    { label: "Middle (median)", value: format(range.median), note: `${ratio.points.length} months` },
  ];
  return (
    <Card className="flex min-w-0 flex-col p-4 sm:p-5">
      <h3 className="text-[1.0625rem] font-semibold tracking-[-0.01em]">{title}</h3>
      <p className="mt-2 text-3xl font-bold tabular-nums">{format(ratio.points[ratio.points.length - 1].value)}</p>
      <p className="mt-1 text-sm">{standingWords(range)}</p>
      <p className="mt-1 text-sm text-muted-foreground">{meaning}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        {figures.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{f.label}</dt>
            <dd className="font-semibold tabular-nums">{f.value}</dd>
            <dd className="text-xs text-muted-foreground">{f.note}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto h-32 pt-3" role="img" aria-label={`${title}, month by month from ${monthLabel(range.since)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={ratio.points} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
            <XAxis dataKey="month" ticks={ratio.points.filter((p, i) => i === 0 || i === ratio.points.length - 1).map((p) => p.month)} interval="preserveStartEnd" tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} />
            <YAxis hide domain={["auto", "auto"]} />
            <Tooltip {...tooltipStyle} labelFormatter={(m: string) => monthLabel(m)} formatter={(v: number) => [format(v), title]} />
            <Line dataKey="value" type="monotone" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{`${ratio.asOf}. Earlier months: month-end.`}</p>
    </Card>
  );
}

/** Every ratio, or with `symbol` only those that read that instrument (for its own page). */
export default function AssetRatios({ symbol }: { symbol?: string }) {
  const wanted = (id: RatioId) => !symbol || RATIO_SYMBOLS[id].includes(symbol);
  const ids = (Object.keys(RATIO_SYMBOLS) as RatioId[]).filter(wanted);
  const { data, isLoading } = useQuery({ queryKey: ["asset-ratios"], queryFn: loadInput, staleTime: STALE_MS, enabled: ids.length > 0 });
  const ratios = data ? buildRatios(data).filter((r) => wanted(r.id)) : [];
  if (ids.length === 0 || (!isLoading && ratios.length === 0)) return null;
  return (
    <section aria-labelledby="ratios-heading" className="mt-10 scroll-mt-28">
      <SectionHeader compact id="ratios-heading" title="One asset measured in another" className="mb-3"
        description="What one thing costs when the price is counted in another, today and month by month since 2017." />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? ids.map((id) => <Skeleton key={id} className="h-[26rem]" />) : ratios.map((r) => <RatioCard key={r.id} ratio={r} />)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Source: Yahoo Finance for gold, silver, copper, Brent and the dollar, NSE for the Nifty 50, EODHD for earlier dollar rates. Figures only, not investment advice.</p>
      <div className="flex flex-wrap gap-x-5">
        <Link to="/global-markets/moves-together" className={`${linkStyle} text-sm`}>See which markets move together</Link>
        <Link to="/markets/returns-by-year" className={`${linkStyle} text-sm`}>See returns by year</Link>
      </div>
    </section>
  );
}
